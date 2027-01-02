import { describe, expect, it } from "vitest";
import {
  WORD_GLOW,
  isRightToLeft,
  WORD_SWELL,
  buildKaraokeLines,
  glowing,
  karaokeSpans,
  paceLimit,
  paceSpans,
  revealFront,
  revealKeys,
  rising,
  splitLetters,
  swellRoom,
  swelling,
  swellingLetter,
  wordMotions,
  wordRevealStyle,
  wordReveals,
  type KaraokeWord,
} from "./lyricsKaraoke";

const word = (text: string, start: number, end: number): KaraokeWord => ({
  text,
  start,
  end,
});

describe("karaokeSpans", () => {
  it("uses the line's start as the lead-in of its first word", () => {
    const spans = karaokeSpans(8, [word("Hello ", 10, 10.5)]);
    expect(spans).toEqual([{ start: 10, end: 10.5 }]);
  });

  it("stops a word's sweep at the next word rather than dragging a rest", () => {
    const spans = karaokeSpans(0, [word("Hold ", 0, 0.4), word("on", 2, 3)]);
    expect(spans).toEqual([
      { start: 0, end: 0.4 },
      { start: 2, end: 3 },
    ]);
  });

  it("never runs a word past its own end", () => {
    const spans = karaokeSpans(0, [word("long ", 0, 4), word("word", 2, 3)]);
    expect(spans[0]).toEqual({ start: 0, end: 2 });
  });
});

describe("paceLimit", () => {
  it("allows twice the pace of the song's median word", () => {
    const lines = [{ start: 0, words: [word("abcde", 0, 0.5)] }];
    expect(paceLimit(lines)).toBe(20);
  });

  it("never drops below ten letters a second", () => {
    const lines = [{ start: 0, words: [word("ab", 0, 10)] }];
    expect(paceLimit(lines)).toBe(10);
  });

  it("leaves plain lyrics unlimited", () => {
    expect(paceLimit([])).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("paceSpans", () => {
  it("spreads a word too quick for the pace into the words after it", () => {
    const words = [word("abcdefghij", 0, 0.2), word("klmno", 0.2, 0.4)];
    const spans = paceSpans(karaokeSpans(0, words), words, 10);
    expect(spans[0].end).toBeCloseTo(0.6);
    expect(spans[1].start).toBeCloseTo(0.6);
  });

  it("lets a rest bring the fill back in step", () => {
    const words = [word("ab", 0, 0.1), word("cd", 2, 2.1)];
    const spans = paceSpans(karaokeSpans(0, words), words, 10);
    expect(spans[1]).toEqual({ start: 2, end: 2.2 });
  });

  it("steps aside when the song sets no pace", () => {
    const words = [word("ab", 0, 1)];
    const spans = karaokeSpans(0, words);
    expect(paceSpans(spans, words, Number.POSITIVE_INFINITY)).toEqual(spans);
  });
});

describe("revealFront", () => {
  const words = [word("ab ", 0, 1), word("cd", 3, 4)];
  const keys = revealKeys(karaokeSpans(0, words), words);

  it("starts empty and ends filled", () => {
    expect(revealFront(keys, 0)).toBe(0);
    expect(revealFront(keys, 4)).toBe(5);
  });

  it("holds still along a rest between words", () => {
    expect(revealFront(keys, 2)).toBeCloseTo(3);
  });

  it("moves through a word while it is sung", () => {
    const front = revealFront(keys, 3.5);
    expect(front).toBeGreaterThan(3);
    expect(front).toBeLessThan(5);
  });
});

describe("isRightToLeft", () => {
  it("skips leading punctuation and symbols before the first letter", () => {
    expect(isRightToLeft("“שלום עולם")).toBe(true);
    expect(isRightToLeft("♪ مرحبا بالعالم")).toBe(true);
    expect(isRightToLeft("…hello world")).toBe(false);
  });
});

describe("wordReveals", () => {
  const words = [word("one ", 0, 1), word("two", 2, 3)];
  const keys = revealKeys(karaokeSpans(0, words), words);

  it("fills a word whole once the sweep has passed it", () => {
    expect(wordReveals(words, keys, 3)).toEqual(["solid", "solid"]);
  });

  it("keeps the soft edge on the word the sweep is crossing", () => {
    const reveal = wordReveals(words, keys, 0.5)[0];
    expect(reveal).not.toBeNull();
    expect(reveal).not.toBe("solid");
    if (reveal && reveal !== "solid") {
      expect(reveal.from).toBeLessThan(reveal.to);
      expect(reveal.to).toBeLessThan(100);
    }
  });

  it("leaves a word the sweep has not reached alone", () => {
    const reveals = wordReveals(words, keys, 0.2);
    expect(reveals[1]).toBeNull();
  });

  it("travels past the word end so the last letters fade in smoothly", () => {
    const timings = [word("world", 3, 4)];
    const spans = karaokeSpans(1, timings);
    const keys = revealKeys(spans, timings);
    const reveal = wordReveals(timings, keys, 3.99, spans)[0];
    expect(reveal).not.toBe("solid");
    if (reveal && reveal !== "solid") {
      expect(reveal.from).toBeGreaterThan(0);
      expect(reveal.to).toBeGreaterThan(100);
    }
  });

  it("starts a later word empty at the exact start of its own span", () => {
    const timings = [word("Hello ", 1, 2), word("world", 3, 4)];
    const spans = karaokeSpans(1, timings);
    const lineKeys = revealKeys(spans, timings);
    expect(wordReveals(timings, lineKeys, 3, spans)[1]).toBeNull();
  });

  it("keeps the soft edge from lighting the next word during a rest", () => {
    const timings = [word("Hello ", 1, 2), word("world", 3, 4)];
    const lineKeys = revealKeys(karaokeSpans(1, timings), timings);
    const spans = karaokeSpans(1, timings);
    expect(wordReveals(timings, lineKeys, 2, spans)).toEqual(["solid", null]);
    expect(wordReveals(timings, lineKeys, 2.9, spans)[1]).toBeNull();
  });
});

describe("word motion", () => {
  it("rises softly over at least the least rise time", () => {
    expect(rising(0, 0.5, 0.55)).toBeCloseTo(0.75);
    expect(rising(0, 0.5, 1.1)).toBe(1);
  });

  it("glows only a syllable held long enough and fades before its end", () => {
    expect(glowing(0, 0.5, 0.25)).toBe(0);
    expect(glowing(0, 1.8, 0.9)).toBeCloseTo(WORD_GLOW);
    expect(glowing(0, 2.6, 1.5)).toBeCloseTo(0.35);
    expect(glowing(0, 2.6, 2.6)).toBe(0);
  });

  it("swells a held word letter by letter and limits wide words", () => {
    expect(swelling(0, 1, 0.5)).toBe(0);
    expect(swelling(0, 3, 1.6)).toBeCloseTo(WORD_SWELL);
    expect(swelling(0, 3, 3.7)).toBe(0);
    expect(swellingLetter(0, 3, 1.6, 2, 4)).toBeGreaterThan(0);
    expect(swellRoom(word("word", 0, 1))).toBe(1);
    expect(swellRoom(word("neighbour", 0, 1))).toBeLessThan(1);
  });

  it("splits splittable words into letters and keeps short words whole", () => {
    expect(splitLetters("held")).toEqual(["h", "e", "l", "d"]);
    expect(splitLetters("a")).toBeNull();
  });

  it("builds motion for words and leaves it still when animation is off", () => {
    const words = [word("held", 1, 5)];
    const spans = karaokeSpans(1, words);
    const motion = wordMotions(words, spans, 3)[0];
    expect(motion.rise).toBeCloseTo(0.75);
    expect(motion.glow).toBeGreaterThan(0);
    expect(motion.letters).toEqual(["h", "e", "l", "d"]);
    expect(motion.swells?.[0]).toBeCloseTo(WORD_SWELL);
    expect(wordMotions(words, spans, 3, false)[0]).toEqual({
      rise: 0,
      glow: 0,
      swell: 0,
      letters: null,
      swells: null,
    });
  });
});

describe("wordRevealStyle", () => {
  it("uses a clipped gradient for the soft edge and a tint for solid", () => {
    expect(wordRevealStyle({ from: 10, to: 40 }, "#fff")).toMatchObject({
      backgroundImage:
        "linear-gradient(90deg, #fff 10.00%, transparent 40.00%)",
      backgroundClip: "text",
      WebkitTextFillColor: "transparent",
    });
    expect(wordRevealStyle("solid", "#fff")).toEqual({
      color: "#fff",
      WebkitTextFillColor: "#fff",
    });
    expect(wordRevealStyle(null, "#fff")).toBeUndefined();
  });
});

describe("buildKaraokeLines", () => {
  it("fills missing word ends from the next word, line end, or next line", () => {
    const lines = buildKaraokeLines([
      {
        time: 1,
        text: "one two",
        isBreak: false,
        end: 4,
        words: [
          { text: "one ", start: 1, end: 2 },
          { text: "two", start: 3 },
        ],
      },
    ]);
    expect(lines.get(0)?.words).toEqual([
      { text: "one ", start: 1, end: 2 },
      { text: "two", start: 3, end: 4 },
    ]);
  });

  it("caps an estimated word end before a long break", () => {
    const lines = buildKaraokeLines([
      {
        time: 1,
        text: "hello",
        isBreak: false,
        end: null,
        words: [{ text: "hello", start: 1 }],
      },
      { time: 10, text: "next", isBreak: false },
    ]);
    expect(lines.get(0)?.spans[0].end).toBeCloseTo(1.5);
    expect(lines.get(0)?.spans[0].end).toBeLessThan(10);
  });

  it("finishes the last word by the start of the next line", () => {
    const lines = buildKaraokeLines([
      {
        time: 0,
        text: "abcdefghijkl",
        isBreak: false,
        end: 0.05,
        words: [{ text: "abcdefghijkl", start: 0, end: 0.05 }],
      },
      {
        time: 0.06,
        text: "slow",
        isBreak: false,
        end: 1.06,
        words: [{ text: "slow", start: 0.06, end: 1.06 }],
      },
      {
        time: 2,
        text: "slow",
        isBreak: false,
        end: 3,
        words: [{ text: "slow", start: 2, end: 3 }],
      },
    ]);
    const first = lines.get(0)!;
    expect(first.spans[0].end).toBeLessThanOrEqual(0.06);
    expect(first.keys[first.keys.length - 1].time).toBeLessThanOrEqual(0.06);
  });

  it("scales consecutive quick words to finish by the next line", () => {
    const slow = [1, 2, 3, 4, 5].map((time) => ({
      time,
      text: "slow",
      isBreak: false,
      end: time + 1,
      words: [{ text: "slow", start: time, end: time + 1 }],
    }));
    const lines = buildKaraokeLines([
      {
        time: 0,
        text: "abcde fghij",
        isBreak: false,
        end: 0.4,
        words: [
          { text: "abcde ", start: 0, end: 0.2 },
          { text: "fghij", start: 0.2, end: 0.4 },
        ],
      },
      { ...slow[0], time: 0.5, end: 1.5 },
      ...slow.slice(1),
    ]);
    const first = lines.get(0)!;
    expect(first.spans[first.spans.length - 1].end).toBeLessThanOrEqual(0.5);
    expect(first.spans.every((span) => span.start < span.end)).toBe(true);
    expect(first.keys[first.keys.length - 1].time).toBeLessThanOrEqual(0.5);
  });

  it("never starts an early word before its timestamp on overlapping lines", () => {
    const lines = buildKaraokeLines([
      {
        time: 0,
        text: "one two three four",
        isBreak: false,
        end: 4,
        words: [
          { text: "one ", start: 0, end: 1 },
          { text: "two ", start: 1, end: 2 },
          { text: "three ", start: 2, end: 3 },
          { text: "four", start: 3, end: 4 },
        ],
      },
      { time: 3, text: "overlap", isBreak: false, end: 4 },
    ]);
    const first = lines.get(0)!;
    expect(first.spans[2].start).toBeCloseTo(2);
  });

  it("finishes a quick last word before a following break row", () => {
    const slow = [2, 3, 4, 5, 6].map((time) => ({
      time,
      text: "slow",
      isBreak: false,
      end: time + 1,
      words: [{ text: "slow", start: time, end: time + 1 }],
    }));
    const lines = buildKaraokeLines([
      {
        time: 0,
        text: "quick",
        isBreak: false,
        end: 0.4,
        words: [{ text: "quick", start: 0, end: 0.4 }],
      },
      { time: 0.4, text: "", isBreak: true, breakEnd: 5 },
      ...slow,
    ]);
    const first = lines.get(0)!;
    expect(first.spans[first.spans.length - 1]!.end).toBeLessThanOrEqual(0.4);
  });

  it("skips breaks and lines without word timings", () => {
    const lines = buildKaraokeLines([
      { time: 0, text: "", isBreak: true },
      { time: 1, text: "line only", isBreak: false },
    ]);
    expect(lines.size).toBe(0);
  });
});
