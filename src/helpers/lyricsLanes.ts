import type { KaraokeSpan, KaraokeWord, RevealKey } from "./lyricsKaraoke";

/**
 * A backing vocal drawn under its line, ported from Sonora's LRC reader
 * (`crates/lyrics/src/lrc.rs`). Lyrics often carry the answer of a second voice
 * in parentheses inside the line, like "I need (and I)". Sonora lifts those
 * spans out of the line and draws them as a quieter lane beneath it instead of
 * letting them read as part of the lead.
 */
export interface LyricLane {
  /** The span as it was written, parentheses included, so the lane reads as an echo. */
  text: string;
  /** The words of the span with their original timings, when the line has them. */
  words: KaraokeWord[];
  start: number | null;
  end: number | null;
  /** Where the span sat in its line, as a character offset and the line's length. */
  position: number;
  length: number;
  spans?: KaraokeSpan[];
  keys?: RevealKey[];
}

export interface LineWithLanes {
  text: string;
  words: KaraokeWord[];
  lanes: LyricLane[];
}

interface Parenthetical {
  from: number;
  to: number;
  innerFrom: number;
  innerTo: number;
}

const characters = (text: string) => [...text].length;

// The scripts Sonora reads from the right: Hebrew, Arabic, Syriac, Thaana and
// their presentation forms. The first strong character of a line decides.
const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFF]/;
const NEUTRAL = /[\s\d.,!?;:'"()[\]{}\-–—]/;

/** Whether a line is read from the right, which mirrors its fill and alignment. */
export function isRightToLeft(text: string): boolean {
  for (const letter of text) {
    if (NEUTRAL.test(letter)) continue;
    return RIGHT_TO_LEFT.test(letter);
  }
  return false;
}
const slice = (chars: readonly string[], from: number, to: number) =>
  chars.slice(from, to).join("");

/** The outermost parentheses of a line, including full-width ones. */
function parentheticals(chars: readonly string[]): Parenthetical[] {
  const spans: Parenthetical[] = [];
  let opened = -1;
  let depth = 0;
  chars.forEach((letter, index) => {
    if (letter === "(" || letter === "（") {
      if (depth === 0) opened = index;
      depth += 1;
      return;
    }
    if ((letter === ")" || letter === "）") && depth > 0) {
      depth -= 1;
      if (depth === 0 && opened >= 0) {
        spans.push({
          from: opened,
          to: index + 1,
          innerFrom: opened + 1,
          innerTo: index,
        });
        opened = -1;
      }
    }
  });
  return spans;
}

/** A word's text with the parenthetical spans cut out of it. */
function withoutSpans(
  chars: readonly string[],
  from: number,
  to: number,
  spans: readonly Parenthetical[],
): string {
  let kept = "";
  let cursor = from;
  for (const span of spans) {
    if (span.from >= to || span.to <= from) continue;
    const end = Math.min(span.from, to);
    if (cursor < end) kept += slice(chars, cursor, end);
    cursor = Math.max(cursor, Math.min(span.to, to));
  }
  if (cursor < to) kept += slice(chars, cursor, to);
  return kept;
}

/**
 * Lift the parenthetical backing vocals out of a lyric line.
 *
 * The lead keeps everything outside the parentheses, with its spacing tidied;
 * each parenthetical becomes a lane of its own. Word timings that fall inside a
 * span move to the lane, so a word-level source keeps its karaoke there too.
 * A line that is nothing but a parenthetical is left alone, since it has no
 * lead to sit under.
 */
export function extractParentheticalLanes(
  text: string,
  words: readonly KaraokeWord[] = [],
): LineWithLanes {
  const chars = [...text];
  const spans = parentheticals(chars);
  if (!spans.length) return { text, words: [...words], lanes: [] };

  const placed: { word: KaraokeWord; from: number; to: number }[] = [];
  let cursor = 0;
  for (const word of words) {
    const length = characters(word.text);
    placed.push({ word, from: cursor, to: cursor + length });
    cursor += length;
  }

  const lanes: LyricLane[] = [];
  for (const span of spans) {
    const inner = slice(chars, span.innerFrom, span.innerTo).trim();
    if (!inner) continue;
    const laneWords = placed
      .filter(({ from, to }) => from < span.to && to > span.from)
      .map(({ word, from, to }) => ({
        text: slice(chars, Math.max(from, span.from), Math.min(to, span.to)),
        start: word.start,
        end: word.end,
      }))
      .filter((word) => word.text.trim());
    lanes.push({
      text: slice(chars, span.from, span.to).trim(),
      words: laneWords,
      start: laneWords[0]?.start ?? null,
      end: laneWords[laneWords.length - 1]?.end ?? null,
      position: span.from,
      length: chars.length,
    });
  }
  if (!lanes.length) return { text, words: [...words], lanes: [] };

  const mainWords = placed
    .map(({ word, from, to }) => ({
      ...word,
      text: withoutSpans(chars, from, to, spans),
    }))
    .filter((word) => word.text.trim());

  let lead = "";
  cursor = 0;
  for (const span of spans) {
    lead += slice(chars, cursor, span.from);
    cursor = span.to;
  }
  lead += slice(chars, cursor, chars.length);
  const leadText = lead.split(/\s+/).filter(Boolean).join(" ");
  // a line that is only a background vocal has no lead to sit under, so it
  // stays a line of its own
  if (!leadText) return { text, words: [...words], lanes: [] };

  return { text: leadText, words: mainWords, lanes };
}
