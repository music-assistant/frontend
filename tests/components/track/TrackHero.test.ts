import { describe, expect, it, vi } from "vitest";
import { trackPlayCountLabel } from "@/components/track/trackData";
import { track as makeTrack } from "../../../tests/fixtures/track";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => (key === "plays" ? "plays" : key),
}));

describe("trackPlayCountLabel", () => {
  it("labels the play count of a library track", () => {
    expect(
      trackPlayCountLabel(makeTrack({ provider: "library", play_count: 1234 })),
    ).toBe("1234 plays");
  });

  it("is undefined at zero plays", () => {
    expect(
      trackPlayCountLabel(makeTrack({ provider: "library", play_count: 0 })),
    ).toBeUndefined();
  });

  it("is undefined for a track of a music source", () => {
    expect(
      trackPlayCountLabel(makeTrack({ provider: "spotify--1", play_count: 5 })),
    ).toBeUndefined();
  });
});
