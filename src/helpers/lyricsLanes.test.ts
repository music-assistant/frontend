import { describe, expect, it } from "vitest";
import { extractParentheticalLanes, isRightToLeft } from "./lyricsLanes";
import type { KaraokeWord } from "./lyricsKaraoke";

const words = (...parts: [string, number, number][]): KaraokeWord[] =>
  parts.map(([text, start, end]) => ({ text, start, end }));

describe("extractParentheticalLanes", () => {
  it("leaves a line without parentheses alone", () => {
    const result = extractParentheticalLanes("just one thing I need");
    expect(result.text).toBe("just one thing I need");
    expect(result.lanes).toEqual([]);
  });

  it("lifts the backing vocal out of the lead line", () => {
    const result = extractParentheticalLanes(
      "I don't want a lot for Christmas, there is just one thing I need (and I)",
    );
    expect(result.text).toBe(
      "I don't want a lot for Christmas, there is just one thing I need",
    );
    expect(result.lanes.map((lane) => lane.text)).toEqual(["(and I)"]);
  });

  it("keeps the spacing of the lead when a span sits inside it", () => {
    const result = extractParentheticalLanes("hold (on) me");
    expect(result.text).toBe("hold me");
  });

  it("keeps nested parentheses together", () => {
    const result = extractParentheticalLanes("wait ((and I) know) now");
    expect(result.text).toBe("wait now");
    expect(result.lanes.map((lane) => lane.text)).toEqual(["((and I) know)"]);
  });

  it("understands full-width parentheses", () => {
    const result = extractParentheticalLanes("待って（and I）");
    expect(result.text).toBe("待って");
    expect(result.lanes.map((lane) => lane.text)).toEqual(["（and I）"]);
  });

  it("moves word timings inside a span to the lane", () => {
    const result = extractParentheticalLanes(
      "need (and I)",
      words(
        ["need ", 10, 11],
        ["(", 11, 11.2],
        ["and ", 11.2, 11.6],
        ["I)", 11.6, 12],
      ),
    );
    expect(result.words.map((word) => word.text)).toEqual(["need "]);
    expect(result.lanes[0].words.map((word) => word.text)).toEqual([
      "(",
      "and ",
      "I)",
    ]);
    expect(result.lanes[0].start).toBe(11);
    expect(result.lanes[0].end).toBe(12);
  });

  it("leaves a line that is only a backing vocal alone", () => {
    const result = extractParentheticalLanes("(and I)");
    expect(result.text).toBe("(and I)");
    expect(result.lanes).toEqual([]);
  });

  it("takes several spans as several lanes", () => {
    const result = extractParentheticalLanes("one (two) three (four)");
    expect(result.text).toBe("one three");
    expect(result.lanes.map((lane) => lane.text)).toEqual(["(two)", "(four)"]);
  });
});

describe("isRightToLeft", () => {
  it("reads Hebrew and Arabic from the right", () => {
    expect(isRightToLeft("שלום עולם")).toBe(true);
    expect(isRightToLeft("مرحبا بالعالم")).toBe(true);
  });

  it("leaves Latin and CJK reading from the left", () => {
    expect(isRightToLeft("hello world")).toBe(false);
    expect(isRightToLeft("こんにちは")).toBe(false);
  });

  it("lets the first strong character decide", () => {
    expect(isRightToLeft('"שלום"')).toBe(true);
    expect(isRightToLeft("2026 hello")).toBe(false);
  });
});
