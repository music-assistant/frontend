import {
  extractParentheticalLanes,
  isRightToLeft,
  type LyricLane,
} from "@/helpers/lyricsLanes";
import type {
  MediaItemLyrics,
  MediaItemLyricsLine,
  MediaItemLyricsWord,
} from "@/plugins/api/interfaces";

export const INTRO_BREAK_LEAD = 5;
export const MIN_BREAK_DURATION = 5;

export interface LyricsDisplayLine {
  time: number;
  text: string;
  isBreak: boolean;
  breakEnd?: number;
  end?: number | null;
  words?: MediaItemLyricsWord[] | null;
  lanes?: LyricLane[];
  rtl?: boolean;
  estimated?: boolean;
}

/** The word-level lyrics document the player can follow, if any. */
export function findWordDocument(
  documents: readonly MediaItemLyrics[] | null | undefined,
): MediaItemLyrics | undefined {
  return (
    documents?.find((doc) => (doc.kind ?? "main") === "main") ?? documents?.[0]
  );
}

/** Whether the chosen document carries word timings. */
export function hasWordTimings(
  documents: readonly MediaItemLyrics[] | null | undefined,
): boolean {
  return !!findWordDocument(documents)?.lines.some(
    (line) => line.words?.some((word) => word.start != null) === true,
  );
}

/** Whether the chosen document carries line or word start times. */
export function hasWordLineTimings(
  documents: readonly MediaItemLyrics[] | null | undefined,
): boolean {
  return !!findWordDocument(documents)?.lines.some(
    (line) =>
      line.start != null ||
      line.words?.some((word) => word.start != null) === true,
  );
}

/**
 * Build display rows from a word-level lyrics document.
 *
 * Lines without word timings stay as line rows. An intro break and gap breaks
 * are added the same way as for LRC rows.
 */
export function buildWordLyricsLines(
  document: MediaItemLyrics,
  includeWords: boolean,
  isTranscript = false,
): LyricsDisplayLine[] {
  const agents = document.agents ?? [];
  let mainAgentId =
    agents.find((agent) => /^(main|lead)$/i.test(agent.role))?.id ?? null;
  if (!mainAgentId && agents.length) {
    const counts = new Map<string, number>();
    for (const line of document.lines) {
      if (line.agent_id) {
        counts.set(line.agent_id, (counts.get(line.agent_id) ?? 0) + 1);
      }
    }
    mainAgentId =
      [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ??
      null;
  }
  const isLead = (line: MediaItemLyricsLine) =>
    !mainAgentId || !line.agent_id || line.agent_id === mainAgentId;
  const leadSource = document.lines.filter(isLead);
  const backingSource = mainAgentId
    ? document.lines.filter((line) => line.agent_id && !isLead(line))
    : [];

  const normalizeWords = (
    line: MediaItemLyricsLine,
    nextLineStart: number | null,
  ) =>
    (line.words ?? []).map((word, index, source) => {
      const previous = source[index - 1];
      const start =
        word.start ?? previous?.end ?? line.start ?? nextLineStart ?? 0;
      const end =
        word.end ??
        source[index + 1]?.start ??
        line.end ??
        nextLineStart ??
        start + 0.5;
      return { text: word.text, start, end: Math.max(start, end) };
    });

  const toDisplayLine = (
    line: MediaItemLyricsLine,
    nextLineStart: number | null,
    extractParentheticals: boolean,
  ): LyricsDisplayLine | null => {
    const time = line.start ?? line.words?.[0]?.start;
    if (time == null) return null;
    const sourceText =
      line.text || (line.words ?? []).map((word) => word.text).join("");
    if (!sourceText.trim() && !line.words?.length) return null;
    const normalized = normalizeWords(line, nextLineStart);
    const canExtract = extractParentheticals && !isTranscript;
    const extracted = canExtract
      ? extractParentheticalLanes(sourceText, includeWords ? normalized : [])
      : { text: sourceText, words: [], lanes: [] };
    const hasLanes = extracted.lanes.length > 0;
    const text = hasLanes ? extracted.text : sourceText;
    const words = includeWords
      ? hasLanes
        ? extracted.words.length
          ? extracted.words
          : null
        : (line.words ?? null)
      : null;
    const lastWord = line.words?.[line.words.length - 1];
    return {
      time,
      end: line.end ?? lastWord?.end ?? null,
      text,
      words,
      lanes: hasLanes ? extracted.lanes : undefined,
      rtl: isRightToLeft(text),
      isBreak: false,
    };
  };

  const sourceLines: LyricsDisplayLine[] = [];
  leadSource.forEach((line, index) => {
    const display = toDisplayLine(
      line,
      leadSource[index + 1]?.start ?? null,
      !line.agent_id,
    );
    if (display) sourceLines.push(display);
  });

  for (const line of backingSource) {
    const backing = toDisplayLine(line, null, false);
    if (!backing) continue;
    const host =
      [...sourceLines].reverse().find((lead) => lead.time <= backing.time) ??
      sourceLines[0];
    if (!host) {
      sourceLines.push(backing);
      continue;
    }
    const normalized = includeWords
      ? (backing.words ?? []).map((word) => ({
          text: word.text,
          start: word.start ?? backing.time,
          end: word.end ?? backing.end ?? backing.time,
        }))
      : [];
    const lane: LyricLane = {
      text: backing.text,
      words: normalized,
      start: backing.time,
      end: backing.end ?? null,
      position: 0,
      length: backing.text.length,
    };
    host.lanes = [...(host.lanes ?? []), lane];
  }
  sourceLines.sort((left, right) => left.time - right.time);
  if (!sourceLines.length) return [];

  const lines: LyricsDisplayLine[] = [];
  const first = sourceLines[0];
  if (!isTranscript && first.time >= INTRO_BREAK_LEAD) {
    lines.push({
      time: first.time - INTRO_BREAK_LEAD,
      text: "",
      isBreak: true,
      breakEnd: first.time,
    });
  }
  sourceLines.forEach((line, index) => {
    lines.push(line);
    const next = sourceLines[index + 1];
    if (!next || line.isBreak) return;
    const end = line.end ?? null;
    if (end == null) return;
    if (next.time - end >= MIN_BREAK_DURATION) {
      lines.push({
        time: end,
        text: "",
        isBreak: true,
        breakEnd: next.time,
      });
    }
  });
  return lines;
}

/** Index of the last line that starts at or before the position. */
export function findActiveLineIndex(
  lines: readonly LyricsDisplayLine[],
  positionMs: number,
): number {
  let index = -1;
  for (let i = 0; i < lines.length; i++) {
    const lineTimeMs = Math.round(lines[i].time * 1000);
    if (lineTimeMs <= positionMs) {
      index = i;
    } else {
      break;
    }
  }
  return index;
}

/** Whether word `wordIndex` on `lineIndex` is lit at the given position. */
export function isWordActiveAt(
  lines: readonly LyricsDisplayLine[],
  lineIndex: number,
  wordIndex: number,
  position: number,
): boolean {
  const line = lines[lineIndex];
  const word = line?.words?.[wordIndex];
  if (!line || !word || word.start == null || position < word.start) {
    return false;
  }
  // A word without an end lasts until the next word, the line end, or the
  // next line when the source does not provide one.
  const end =
    word.end ??
    line.words?.[wordIndex + 1]?.start ??
    line.end ??
    lines[lineIndex + 1]?.time ??
    Number.POSITIVE_INFINITY;
  return position < end;
}

/** The active line and word indices at the given position, if any. */
export function findActiveWord(
  lines: readonly LyricsDisplayLine[],
  position: number,
): { lineIndex: number; wordIndex: number } | null {
  const lineIndex = findActiveLineIndex(lines, Math.round(position * 1000));
  const line = lines[lineIndex];
  if (!line?.words?.length) return null;
  for (let wordIndex = 0; wordIndex < line.words.length; wordIndex++) {
    if (isWordActiveAt(lines, lineIndex, wordIndex, position)) {
      return { lineIndex, wordIndex };
    }
  }
  return null;
}
