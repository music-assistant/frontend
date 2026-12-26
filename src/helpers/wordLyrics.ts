import type {
  MediaItemLyrics,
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
  const sourceLines: LyricsDisplayLine[] = [];
  for (const line of document.lines) {
    const time = line.start ?? line.words?.[0]?.start;
    if (time == null) continue;
    const text =
      line.text || (line.words ?? []).map((word) => word.text).join("");
    if (!text.trim() && !line.words?.length) continue;
    const lastWord = line.words?.[line.words.length - 1];
    sourceLines.push({
      time,
      end: line.end ?? lastWord?.end ?? null,
      text,
      words: includeWords && line.words?.length ? line.words : null,
      isBreak: false,
    });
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
    // Only a real end time can reveal an instrumental gap. A missing end
    // must not become the word or line start, or the last word gets cut off.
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
