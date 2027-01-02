import {
  buildWordLyricsLines,
  findActiveWord,
  findWordDocument,
  hasWordLineTimings,
  hasWordTimings,
  INTRO_BREAK_LEAD,
} from "@/helpers/wordLyrics";
import type { MediaItemLyrics } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";

const document = (
  lines: MediaItemLyrics["lines"],
  kind?: MediaItemLyrics["kind"],
): MediaItemLyrics => ({ kind, lines });

const word = (text: string, start: number, end?: number) => ({
  text,
  start,
  end,
});

describe("findWordDocument", () => {
  it("prefers the main document", () => {
    const main = document([{ text: "main", start: 1 }], "main");
    const translation = document(
      [{ text: "translation", start: 1 }],
      "translation",
    );
    expect(findWordDocument([translation, main])).toBe(main);
  });

  it("treats a document without a kind as main", () => {
    const untagged = document([{ text: "untagged", start: 1 }]);
    const translation = document(
      [{ text: "translation", start: 1 }],
      "translation",
    );
    expect(findWordDocument([translation, untagged])).toBe(untagged);
  });

  it("falls back to the first document and handles empty input", () => {
    const first = document([{ text: "first", start: 1 }], "translation");
    const second = document([{ text: "second", start: 1 }], "pronunciation");
    expect(findWordDocument([first, second])).toBe(first);
    expect(findWordDocument([])).toBeUndefined();
    expect(findWordDocument(null)).toBeUndefined();
    expect(findWordDocument(undefined)).toBeUndefined();
  });
});

describe("word timing checks", () => {
  it("detects word timings only in the chosen document", () => {
    const lineOnly = document([{ text: "line", start: 1 }], "main");
    const withWords = document(
      [{ text: "words", start: 1, words: [word("words", 1, 2)] }],
      "translation",
    );
    expect(hasWordTimings([lineOnly])).toBe(false);
    expect(hasWordTimings([lineOnly, withWords])).toBe(false);
    expect(hasWordTimings([withWords, lineOnly])).toBe(false);
    expect(
      hasWordTimings([
        document([{ text: "words", start: 1, words: [word("words", 1)] }]),
      ]),
    ).toBe(true);
    expect(hasWordTimings(null)).toBe(false);
  });

  it("requires at least one word with a start time", () => {
    const untimed = document([
      { text: "words", start: 1, words: [{ text: "words" }] },
    ]);
    expect(hasWordTimings([untimed])).toBe(false);

    untimed.lines[0].words = [{ text: "untimed" }, word(" timed", 2)];
    expect(hasWordTimings([untimed])).toBe(true);
  });

  it("detects line and word start times", () => {
    expect(hasWordLineTimings([document([{ text: "line", start: 1 }])])).toBe(
      true,
    );
    expect(
      hasWordLineTimings([
        document([{ text: "line", words: [word("line", 1)] }]),
      ]),
    ).toBe(true);
    expect(hasWordLineTimings([document([{ text: "untimed" }])])).toBe(false);
    expect(hasWordLineTimings([])).toBe(false);
  });
});

describe("buildWordLyricsLines", () => {
  it("keeps lines without word timings and adds intro and gap breaks", () => {
    const lines = buildWordLyricsLines(
      document([
        {
          text: "first line",
          start: 20,
          end: 21,
          words: [word("first ", 20, 20.5), word("line", 20.5, 21)],
        },
        { text: "plain line", start: 30 },
      ]),
      true,
    );

    expect(lines.map((line) => [line.time, line.isBreak, line.text])).toEqual([
      [20 - INTRO_BREAK_LEAD, true, ""],
      [20, false, "first line"],
      [21, true, ""],
      [30, false, "plain line"],
    ]);
    expect(lines[1].words?.map((part) => part.text)).toEqual([
      "first ",
      "line",
    ]);
    expect(lines[3].words).toBeNull();
  });

  it("drops words when includeWords is false", () => {
    const lines = buildWordLyricsLines(
      document([
        {
          text: "first",
          start: 1,
          end: 2,
          words: [word("first", 1, 2)],
        },
        { text: "second", start: 3 },
      ]),
      false,
    );
    expect(lines[0].words).toBeNull();
    expect(lines[1].isBreak).toBe(false);
  });

  it("keeps the gap break from the last word end when words are hidden", () => {
    const lines = buildWordLyricsLines(
      document([
        {
          text: "hello",
          start: 1,
          words: [word("hello", 1, 2)],
        },
        { text: "next", start: 10 },
      ]),
      false,
    );
    expect(lines.map((line) => [line.time, line.isBreak, line.text])).toEqual([
      [1, false, "hello"],
      [2, true, ""],
      [10, false, "next"],
    ]);
  });

  it("does not add an intro break for transcripts or without a real end", () => {
    const transcript = buildWordLyricsLines(
      document([{ text: "line", start: 20 }]),
      true,
      true,
    );
    expect(transcript).toHaveLength(1);

    const lines = buildWordLyricsLines(
      document([
        { text: "hello", start: 1, words: [word("hello", 1)] },
        { text: "next", start: 10 },
      ]),
      true,
    );
    expect(lines.map((line) => line.isBreak)).toEqual([false, false]);
  });
});

describe("backing vocal and agent lanes", () => {
  it("lifts parenthetical words into a timed lane", () => {
    const lines = buildWordLyricsLines(
      document([
        {
          text: "need (and I)",
          start: 1,
          end: 2,
          words: [
            word("need ", 1, 1.5),
            word("(", 1.5, 1.6),
            word("and ", 1.6, 1.8),
            word("I)", 1.8, 2),
          ],
        },
      ]),
      true,
    );

    expect(lines.map((line) => line.text)).toEqual(["need"]);
    expect(lines[0].words?.map((part) => part.text)).toEqual(["need "]);
    expect(lines[0].lanes?.map((lane) => lane.text)).toEqual(["(and I)"]);
    expect(lines[0].lanes?.[0].words.map((part) => part.text)).toEqual([
      "(",
      "and ",
      "I)",
    ]);
  });

  it("hangs a backing agent's line under its lead line as a lane", () => {
    const doc: MediaItemLyrics = {
      ...document([
        {
          text: "lead line",
          start: 1,
          end: 3,
          agent_id: "lead",
          words: [word("lead line", 1, 3)],
        },
        {
          text: "backing line",
          start: 1.5,
          end: 2.5,
          agent_id: "back",
          words: [word("backing line", 1.5, 2.5)],
        },
      ]),
      agents: [
        { id: "lead", role: "main" },
        { id: "back", role: "backing" },
      ],
    };

    const lines = buildWordLyricsLines(doc, true);

    expect(lines.map((line) => line.text)).toEqual(["lead line"]);
    expect(lines[0].lanes?.map((lane) => lane.text)).toEqual(["backing line"]);
    expect(lines[0].lanes?.[0].start).toBe(1.5);
  });
});

describe("findActiveWord", () => {
  const lines = buildWordLyricsLines(
    document([
      {
        text: "Hello world",
        start: 1,
        words: [word("Hello ", 1, 2), word("world", 3)],
      },
      { text: "next", start: 5 },
    ]),
    true,
  );

  it("checks word, line end and next-line bounds", () => {
    expect(findActiveWord(lines, 0.5)).toBeNull();
    expect(findActiveWord(lines, 1)).toEqual({ lineIndex: 0, wordIndex: 0 });
    expect(findActiveWord(lines, 2)).toBeNull();
    expect(findActiveWord(lines, 3)).toEqual({ lineIndex: 0, wordIndex: 1 });
    expect(findActiveWord(lines, 4.8)).toEqual({ lineIndex: 0, wordIndex: 1 });
    expect(findActiveWord(lines, 5)).toBeNull();
  });

  it("returns null on line-only rows or empty lines", () => {
    expect(findActiveWord(lines, 6)).toBeNull();
    expect(findActiveWord([], 1)).toBeNull();
  });
});
