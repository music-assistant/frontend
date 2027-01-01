/**
 * Word-level karaoke sweep for the lyrics viewer.
 *
 * A line follows one monotone curve through its word timings instead of
 * restarting at every word. The fill keeps a pace a reader can follow and has
 * one soft edge, so neighbouring words hand the highlight over without a jump.
 * Every value depends only on the playback position, so seeking lands the fill
 * exactly where it belongs.
 */

import type { LyricsDisplayLine } from "@/helpers/wordLyrics";

export interface KaraokeWord {
  text: string;
  start: number;
  end: number;
}

export interface KaraokeSpan {
  start: number;
  end: number;
}

export interface RevealKey {
  time: number;
  offset: number;
}

/** The filled part of one word, as percentages of its width, or none at all. */
export type WordReveal = { from: number; to: number } | "solid" | null;

export interface KaraokeLine {
  words: KaraokeWord[];
  keys: RevealKey[];
}

// How fast the fill may run, in multiples of the song's median pace and
// letters a second at the slowest.
const PACE_HEADROOM = 2;
const PACE_LEAST = 10;
// How far the fill may fall behind the singing while it keeps to the pace.
const PACE_LAG = 0.4;
// How wide the soft leading edge of the fill is, in characters.
const EDGE_CHARS = 2.4;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const characters = (text: string) => [...text].length;
const lettersIn = (word: KaraokeWord) =>
  Math.max(1, characters(word.text.trim()));

/**
 * When each word is sung, from the line's start to the last word's end.
 *
 * A word's fill ends at its own end, or at the next word's start when one
 * follows, so a rest between words is not dragged into the sweep.
 */
export function karaokeSpans(
  lineStart: number,
  words: readonly KaraokeWord[],
): KaraokeSpan[] {
  return words.map((word, index) => {
    const start = index === 0 ? Math.min(lineStart, word.start) : word.start;
    const sung = Math.max(word.end, start);
    const next = words[index + 1];
    const end = next
      ? sung > start
        ? Math.min(Math.max(next.start, start), sung)
        : Math.max(next.start, start)
      : sung;
    return { start, end };
  });
}

/**
 * The fastest the fill may run through a song, in letters a second: twice the
 * pace of its median word, and never below ten.
 */
export function paceLimit(
  lines: readonly { start: number; words: readonly KaraokeWord[] }[],
): number {
  const paces: number[] = [];
  for (const line of lines) {
    const spans = karaokeSpans(line.start, line.words);
    line.words.forEach((word, index) => {
      const span = spans[index];
      if (!span) return;
      paces.push(lettersIn(word) / Math.max(0.01, span.end - span.start));
    });
  }
  if (!paces.length) return Number.POSITIVE_INFINITY;
  paces.sort((left, right) => left - right);
  const median = paces[Math.floor(paces.length / 2)];
  return Math.max(median * PACE_HEADROOM, PACE_LEAST);
}

/**
 * Retime a line's spans so the fill never runs faster than `pace` letters a
 * second. A word too quick for that pace ends later, pushing the words after
 * it along until a rest lets the fill catch up, and the fill never falls more
 * than `PACE_LAG` behind the singing.
 */
export function paceSpans(
  spans: readonly KaraokeSpan[],
  words: readonly KaraokeWord[],
  pace: number,
): KaraokeSpan[] {
  if (!Number.isFinite(pace)) return [...spans];
  let free = 0;
  return spans.map((span, index) => {
    const word = words[index];
    if (!word) return span;
    const begin = Math.min(Math.max(span.start, free), span.start + PACE_LAG);
    const least = lettersIn(word) / pace;
    const finish = Math.max(
      Math.min(begin + least, span.end + PACE_LAG),
      span.end,
      begin,
    );
    free = finish;
    return { start: begin, end: finish };
  });
}

/**
 * The times and character offsets the fill passes through one line, as
 * (time, offset) pairs. A word contributes its start and end, so the curve
 * holds still over a rest and runs through the word while it is sung.
 */
export function revealKeys(
  spans: readonly KaraokeSpan[],
  words: readonly KaraokeWord[],
): RevealKey[] {
  const keys: RevealKey[] = [];
  const push = (time: number, offset: number) => {
    const last = keys[keys.length - 1];
    if (last && time <= last.time) {
      last.offset = Math.max(last.offset, offset);
      return;
    }
    keys.push({ time, offset: Math.max(offset, last?.offset ?? 0) });
  };
  let offset = 0;
  words.forEach((word, index) => {
    const span = spans[index];
    if (!span) return;
    const from = offset;
    offset += Math.max(1, characters(word.text));
    push(span.start, from);
    push(span.end, offset);
  });
  return keys;
}

/**
 * How far the fill has reached across a line at `at`, in character offsets.
 *
 * A monotone cubic through the keys (PCHIP): it never overshoots a key, eases
 * in from the first and out to the last, and holds still along a rest.
 */
export function revealFront(keys: readonly RevealKey[], at: number): number {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (!first || !last) return 0;
  if (at <= first.time) return 0;
  if (at >= last.time) return last.offset;
  if (keys.length < 2) return 0;

  let segment = 0;
  while (segment < keys.length - 2 && at >= keys[segment + 1].time) segment++;

  const slope = (index: number) => {
    const left = keys[index];
    const right = keys[index + 1];
    return (
      (right.offset - left.offset) /
      Math.max(Number.EPSILON, right.time - left.time)
    );
  };
  const span = (index: number) => keys[index + 1].time - keys[index].time;
  const tangent = (index: number) => {
    if (index === 0 || index + 1 >= keys.length) return 0;
    const before = slope(index - 1);
    const after = slope(index);
    if (before <= 0 || after <= 0) return 0;
    const left = span(index - 1);
    const right = span(index);
    const w1 = 2 * right + left;
    const w2 = right + 2 * left;
    return (w1 + w2) / (w1 / before + w2 / after);
  };

  const start = keys[segment];
  const end = keys[segment + 1];
  const height = Math.max(Number.EPSILON, span(segment));
  const s = clamp01((at - start.time) / height);
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * start.offset +
    (s3 - 2 * s2 + s) * height * tangent(segment) +
    (-2 * s3 + 3 * s2) * end.offset +
    (s3 - s2) * height * tangent(segment + 1)
  );
}

/**
 * The filled part of every word of a line at `position`. The soft edge is
 * centred on the front and keeps one width across the line, so neighbouring
 * words hand the sweep over without a seam.
 */
export function wordReveals(
  words: readonly KaraokeWord[],
  keys: readonly RevealKey[],
  position: number,
): WordReveal[] {
  const reach = revealFront(keys, position);
  if (reach <= 0) return words.map(() => null);
  const widths = words.map((word) => Math.max(1, characters(word.text)));
  const total = widths.reduce((sum, width) => sum + width, 0);
  const front = reach * ((total + EDGE_CHARS) / total);
  let offset = 0;
  return words.map((word, index) => {
    const width = widths[index];
    const from = offset;
    offset += width;
    const start = ((front - EDGE_CHARS / 2 - from) / width) * 100;
    const end = ((front + EDGE_CHARS / 2 - from) / width) * 100;
    if (end <= 0) return null;
    if (start >= 100) return "solid";
    return { from: start, to: end };
  });
}

/** The style of one word's sweep highlight. */
export function wordRevealStyle(
  reveal: WordReveal,
  tint: string,
): Record<string, string> | undefined {
  if (!reveal) return undefined;
  if (reveal === "solid") {
    return { color: tint, WebkitTextFillColor: tint };
  }
  return {
    backgroundImage: `linear-gradient(90deg, ${tint} ${reveal.from.toFixed(2)}%, transparent ${reveal.to.toFixed(2)}%)`,
    backgroundClip: "text",
    WebkitBackgroundClip: "text",
    color: "transparent",
    WebkitTextFillColor: "transparent",
  };
}

function normalizeWords(
  line: LyricsDisplayLine,
  nextLineStart: number | null,
): KaraokeWord[] {
  const source = line.words ?? [];
  return source.map((word, index) => {
    const previous = source[index - 1];
    const start =
      word.start ?? previous?.end ?? line.time ?? nextLineStart ?? 0;
    const end =
      word.end ??
      source[index + 1]?.start ??
      line.end ??
      nextLineStart ??
      start + 0.5;
    return { text: word.text, start, end: Math.max(start, end) };
  });
}

/**
 * Build the sweep keys of every word line in a displayed lyrics list, with
 * the pace limit shared across the song.
 */
export function buildKaraokeLines(
  lines: readonly LyricsDisplayLine[],
): Map<number, KaraokeLine> {
  const entries: { index: number; start: number; words: KaraokeWord[] }[] = [];
  lines.forEach((line, index) => {
    if (line.isBreak || !line.words?.length) return;
    const nextLineStart =
      lines.slice(index + 1).find((next) => !next.isBreak)?.time ?? null;
    const words = normalizeWords(line, nextLineStart);
    if (!words.length) return;
    entries.push({ index, start: line.time, words });
  });
  const pace = paceLimit(entries);
  const result = new Map<number, KaraokeLine>();
  for (const entry of entries) {
    const spans = paceSpans(
      karaokeSpans(entry.start, entry.words),
      entry.words,
      pace,
    );
    result.set(entry.index, {
      words: entry.words,
      keys: revealKeys(spans, entry.words),
    });
  }
  return result;
}
