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

const WIDE =
  /[\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFF60]/;
const ESTIMATED_CHARS_PER_SECOND = 12;
const ESTIMATED_LEAST = 1;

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

export interface KaraokeLane {
  words: KaraokeWord[];
  spans: KaraokeSpan[];
  keys: RevealKey[];
}

export interface KaraokeLine extends KaraokeLane {
  lanes: KaraokeLane[];
}

export interface WordMotion {
  rise: number;
  glow: number;
  /** The whole-word swell, used when a word cannot be split into letters. */
  swell: number;
  /** The letters of a long-held word, drawn one by one. */
  letters: string[] | null;
  /** How much each of those letters grows at the current position. */
  swells: number[] | null;
}

/** How far a fully sung word stands above its line, in em. */
export const WORD_RISE = 0.07;
/** The opacity of the glow over a syllable held long enough. */
export const WORD_GLOW = 0.25;
/** How soft that glow is, in em. */
export const WORD_GLOW_BLUR = 0.14;
/** How much larger a fully swollen word grows. */
export const WORD_SWELL = 0.1;

// A syllable held this long starts to glow, and one held GLOW_LONG glows fully.
const GLOW_SHORT = 0.9;
const GLOW_LONG = 1.8;
// A syllable held this long brightens up to GLOW_MOST over its first half.
const GLOW_LONGEST = 2.6;
const GLOW_MOST = 0.35;
// How long a glow takes to gather and to fade before its syllable ends.
const GLOW_FADE = 0.7;
// A syllable held this long starts to swell, and one held SWELL_LONG swells fully.
const SWELL_SHORT = 1.5;
const SWELL_LONG = 2.5;
// How long a swollen word takes to settle back once its syllable ends.
const SWELL_SETTLE = 0.7;
// How much of its syllable a swollen word takes to grow.
const SWELL_GROW = 0.5;
// How far into its syllable the last letter starts to grow, after the first.
const SWELL_SPREAD = 0.35;
// How long the last letter of a swollen syllable waits after the first before
// it settles back.
const SWELL_WAVE = 0.15;
// How far past either end of a word it may swell, in verse sizes.
const SWELL_ROOM = 0.1;
// The shortest time a word takes to rise, so a quick word still lands softly.
const RISE_LEAST = 1.1;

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

// The scripts read from the right: Hebrew, Arabic, Syriac, Thaana and their
// presentation forms. The first strong character of a line decides.
const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFF]/;
const NEUTRAL = /[^\p{L}]/u;

/** Whether a line is read from the right, which mirrors its fill and alignment. */
export function isRightToLeft(text: string): boolean {
  for (const letter of text) {
    if (NEUTRAL.test(letter)) continue;
    return RIGHT_TO_LEFT.test(letter);
  }
  return false;
}

/** Smoothstep, matching the ease in and out the motion uses. */
const smooth = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

const progress = (start: number, end: number, at: number) => {
  if (at <= start) return 0;
  if (at >= end) return 1;
  return (at - start) / (end - start);
};

/**
 * When each word is sung, from the line's start to the last word's end.
 *
 * A word's fill ends at its own end, or at the next word's start when one
 * follows, so a rest between words is not dragged into the sweep.
 */
export function karaokeSpans(
  _lineStart: number,
  words: readonly KaraokeWord[],
): KaraokeSpan[] {
  return words.map((word, index) => {
    const start = word.start;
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
  spans?: readonly KaraokeSpan[],
): WordReveal[] {
  const reach = revealFront(keys, position);
  if (reach <= 0) return words.map(() => null);
  const widths = words.map((word) => Math.max(1, characters(word.text)));
  let offset = 0;
  return words.map((word, index) => {
    const width = widths[index];
    const from = offset;
    offset += width;
    const span = spans?.[index];
    // Do not spill the soft edge into a word before the singer reaches it,
    // and keep a finished word lit through a rest before the next line.
    if (span && position < span.start) return null;
    if (span && position >= span.end) return "solid";
    const local = clamp01((reach - from) / width);
    if (local <= 0) return null;
    if (local >= 1) return "solid";
    const to = local * (1 + EDGE_CHARS / width) * 100;
    const start = Math.max(0, to - (EDGE_CHARS / width) * 100);
    return { from: start, to };
  });
}

/**
 * How far a word sung from `start` to `end` has risen at `position`, from 0 to
 * 1. A word starts rising when the sweep reaches it, in a slow ease-out that
 * stretches to the word's own length when that is longer than `RISE_LEAST`.
 */
export function rising(start: number, end: number, position: number): number {
  const held = Math.max(0, end - start);
  const span = Math.max(held, RISE_LEAST);
  const done = progress(start, start + span, position);
  return 1 - (1 - done) * (1 - done);
}

/**
 * The opacity of the glow over a syllable sung from `start` to `end`. Only a
 * syllable held past `GLOW_SHORT` glows. The glow gathers over the start of the
 * hold, keeps brightening through the first half of a hold past `GLOW_LONG`,
 * and is gone by the time the syllable ends.
 */
export function glowing(start: number, end: number, position: number): number {
  const held = Math.max(0, end - start);
  const weight = smooth((held - GLOW_SHORT) / (GLOW_LONG - GLOW_SHORT));
  if (weight <= 0) return 0;
  const fade = Math.min(held / 2, GLOW_FADE);
  const gather = smooth(progress(start, start + fade, position));
  const gone = smooth(progress(end - fade, end, position));
  const longer = smooth((held - GLOW_LONG) / (GLOW_LONGEST - GLOW_LONG));
  const swell = smooth(progress(start + fade, start + held / 2, position));
  return (
    (WORD_GLOW * weight + (GLOW_MOST - WORD_GLOW) * longer * swell) *
    gather *
    (1 - gone)
  );
}

/** Whether a syllable is held long enough to swell at all. */
export function swellable(held: number): boolean {
  return held > SWELL_SHORT;
}

export function swelling(start: number, end: number, position: number): number {
  return swellingLetter(start, end, position, 0, 1);
}

/**
 * How much larger the `letter`th of a syllable's `letters` is drawn at
 * `position`. The letters start to grow one after another over the first part
 * of the syllable and are full grown well before it ends, then settle back one
 * after another once it has. A syllable that cannot be split into letters asks
 * for the whole word with letter 0 of 1.
 */
export function swellingLetter(
  start: number,
  end: number,
  position: number,
  letter: number,
  letters: number,
): number {
  const held = Math.max(0, end - start);
  const weight = smooth((held - SWELL_SHORT) / (SWELL_LONG - SWELL_SHORT));
  if (weight <= 0) return 0;
  const along = letter / Math.max(1, letters);
  const from = start + held * SWELL_SPREAD * along;
  const grow = smooth(progress(from, from + held * SWELL_GROW, position));
  const settleFrom = end + SWELL_WAVE * along;
  const settle = smooth(
    progress(settleFrom, settleFrom + SWELL_SETTLE, position),
  );
  return WORD_SWELL * weight * grow * (1 - settle);
}

// Only scripts whose letters stand on their own may be drawn one by one.
// Arabic, Indic and the other joining scripts break into their base glyphs if
// they are split, so those keep the word-level swell.
const SPLITTABLE_SCRIPT =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{M}\p{Zs}\p{P}\p{N}]+$/u;

type Segmenter = {
  segment(input: string): Iterable<{ segment: string }>;
};
type SegmenterConstructor = new (
  locales?: string | string[],
  options?: { granularity: "grapheme" },
) => Segmenter;

const SegmenterClass = (Intl as unknown as { Segmenter?: SegmenterConstructor })
  .Segmenter;
const segmenter = SegmenterClass
  ? new SegmenterClass(undefined, { granularity: "grapheme" })
  : null;
const letterCache = new Map<string, string[] | null>();
/** A long party session should not keep every word it ever sang. */
const LETTER_CACHE_LIMIT = 512;

/**
 * A word split into the letters it is drawn with, or null when it must stay
 * whole. Grapheme clusters keep combining marks and flag emoji together, and
 * joining scripts, punctuation-only words and single letters are left alone.
 */
export function splitLetters(text: string): string[] | null {
  const cached = letterCache.get(text);
  if (cached !== undefined) return cached;
  let letters: string[] | null = null;
  if (segmenter && SPLITTABLE_SCRIPT.test(text)) {
    const parts = [...segmenter.segment(text)].map((part) => part.segment);
    if (parts.length > 1) letters = parts;
  }
  if (letterCache.size >= LETTER_CACHE_LIMIT) letterCache.clear();
  letterCache.set(text, letters);
  return letters;
}

/**
 * How much of its full swell a word may use before it would reach into its
 * neighbours. A word may grow `SWELL_ROOM` past either end, so the longer it
 * is the less it may grow.
 */
export function swellRoom(word: KaraokeWord): number {
  const letters = Math.max(1, characters(word.text.trim()));
  return Math.min(1, (2 * SWELL_ROOM) / (letters * 0.05));
}

/** The motion of every word of a line at the current position. */
export function wordMotions(
  words: readonly KaraokeWord[],
  spans: readonly KaraokeSpan[],
  position: number,
  animate = true,
): WordMotion[] {
  return words.map((word, wordIndex) => {
    const span = spans[wordIndex];
    if (!animate || !span) {
      return { rise: 0, glow: 0, swell: 0, letters: null, swells: null };
    }
    const room = swellRoom(word);
    // Only a syllable held long enough to swell is split into letters, so
    // every other word keeps its kerning. Joining scripts stay whole.
    const letters = swellable(span.end - span.start)
      ? splitLetters(word.text)
      : null;
    return {
      rise: rising(span.start, span.end, position),
      glow: glowing(span.start, span.end, position),
      swell: letters ? 0 : swelling(span.start, span.end, position) * room,
      letters,
      swells: letters
        ? letters.map(
            (_, letter) =>
              swellingLetter(
                span.start,
                span.end,
                position,
                letter,
                letters.length,
              ) * room,
          )
        : null,
    };
  });
}

/** The style of one word's sweep highlight. */
export function wordRevealStyle(
  reveal: WordReveal,
  tint: string,
  rtl = false,
): Record<string, string> | undefined {
  if (!reveal) return undefined;
  if (reveal === "solid") {
    return { color: tint, WebkitTextFillColor: tint };
  }
  return {
    backgroundImage: `linear-gradient(${rtl ? 270 : 90}deg, ${tint} ${reveal.from.toFixed(2)}%, transparent ${reveal.to.toFixed(2)}%)`,
    backgroundClip: "text",
    WebkitBackgroundClip: "text",
    color: "transparent",
    WebkitTextFillColor: "transparent",
  };
}

const ESTIMATED_WORD_END = 0.5;

/** Split a word written without spaces into one timed unit per character. */
export function splitWideWord(word: KaraokeWord): KaraokeWord[] {
  const trailing = /\s*$/.exec(word.text)?.[0] ?? "";
  const core = word.text.slice(0, word.text.length - trailing.length);
  if (!core || ![...core].every((letter) => WIDE.test(letter))) return [word];
  const parts = splitLetters(core) ?? [...core];
  if (parts.length <= 1) return [word];
  const span = (word.end - word.start) / parts.length;
  return parts.map((text, index) => ({
    text: index === parts.length - 1 ? text + trailing : text,
    start: word.start + span * index,
    end: word.start + span * (index + 1),
  }));
}

/** Split a line without word timings into timed word tokens by length. */
export function estimateWords(
  text: string,
  start: number,
  end: number,
): KaraokeWord[] {
  const tokens = text.match(/\S+\s*/g);
  if (!tokens?.length) return [];
  const total = tokens.reduce((sum, token) => sum + characters(token), 0);
  const duration = Math.max(0, end - start);
  let used = 0;
  return tokens.flatMap((token, index) => {
    const from = start + (duration * used) / total;
    used += characters(token);
    const to =
      index === tokens.length - 1 ? end : start + (duration * used) / total;
    return splitWideWord({ text: token, start: from, end: to });
  });
}

/** Estimated fill duration for a line-synced row. */
export function estimatedSweepLength(text: string, gap: number): number {
  const estimate = characters(text.trim()) / ESTIMATED_CHARS_PER_SECOND;
  if (gap > 0) return Math.min(gap, Math.max(estimate, ESTIMATED_LEAST));
  return Math.max(estimate, ESTIMATED_LEAST);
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
    const fallbackEnd = start + ESTIMATED_WORD_END;
    // Do not stretch a word through a long instrumental break when the source
    // has no end for it.
    const estimatedEnd =
      nextLineStart == null
        ? fallbackEnd
        : Math.min(nextLineStart, fallbackEnd);
    const end =
      word.end ??
      source[index + 1]?.start ??
      line.end ??
      Math.max(start, estimatedEnd);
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
    const baseSpans = karaokeSpans(entry.start, entry.words);
    let spans = paceSpans(baseSpans, entry.words, pace);
    // Finish by the next row, including an instrumental break row. Only
    // reduce the delay that the pace limit added; never start earlier than
    // the source timing, and leave overlapping lines as they are.
    const nextRowStart = lines[entry.index + 1]?.time ?? null;
    const lastBase = baseSpans[baseSpans.length - 1];
    const last = spans[spans.length - 1];
    if (
      nextRowStart != null &&
      last &&
      lastBase &&
      last.end > nextRowStart &&
      lastBase.end <= nextRowStart &&
      Number.isFinite(pace)
    ) {
      let low = pace;
      let high = Math.max(pace, 10);
      while (
        high < 1e9 &&
        paceSpans(baseSpans, entry.words, high)[spans.length - 1]!.end >
          nextRowStart
      ) {
        high *= 2;
      }
      for (let step = 0; step < 30; step++) {
        const mid = (low + high) / 2;
        const candidate = paceSpans(baseSpans, entry.words, mid);
        if (candidate[spans.length - 1]!.end <= nextRowStart) {
          high = mid;
        } else {
          low = mid;
        }
      }
      spans = paceSpans(baseSpans, entry.words, high);
    }
    const line = lines[entry.index];
    const lanes: KaraokeLane[] = [];
    for (const lane of line?.lanes ?? []) {
      if (!lane.words.length) continue;
      const laneStart = lane.start ?? entry.start;
      const laneSpans = paceSpans(
        karaokeSpans(laneStart, lane.words),
        lane.words,
        pace,
      );
      lanes.push({
        words: lane.words,
        spans: laneSpans,
        keys: revealKeys(laneSpans, lane.words),
      });
    }
    result.set(entry.index, {
      words: entry.words,
      spans,
      keys: revealKeys(spans, entry.words),
      lanes,
    });
  }
  return result;
}
