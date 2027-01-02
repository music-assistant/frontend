import { describe, expect, it } from "vitest";
import { audiobook } from "../../tests/fixtures/audiobook";
import { track } from "../../tests/fixtures/track";
import { getFullName } from "./full_name";

describe("getFullName", () => {
  it.each([
    [audiobook({ name: "Saga", subtitle: "Part 1" }), "Saga | Part 1"],
    [audiobook({ name: "Saga", subtitle: null }), "Saga"],
    [audiobook({ name: "Saga" }), "Saga"],
    [track({ name: "Song" }), "Song"],
  ])("adds the subtitle only when there is one", (item, expected) => {
    expect(getFullName(item)).toBe(expected);
  });
});
