import { describe, expect, it } from "vitest";
import { parseTrackInfo } from "./trackInfo";

describe("parseTrackInfo", () => {
  it("brings the steps of a curve to a scale from 0 to 1", () => {
    expect(
      parseTrackInfo({
        start_us: 1_234_000,
        duration: 215.3,
        bpm: 128,
        beats_per_bar: 4,
        key: "F#",
        mode: "minor",
        energy: [0, 51, 255],
        bass: [51, 0],
        vocals: [255],
      }),
    ).toEqual({
      startUs: 1_234_000,
      duration: 215.3,
      bpm: 128,
      beatsPerBar: 4,
      key: "F#",
      mode: "minor",
      energy: Float32Array.of(0, 0.2, 1),
      bass: Float32Array.of(0.2, 0),
      vocals: Float32Array.of(1),
    });
  });

  it.each([
    ["the server does not know", { start_us: null, energy: null }],
    ["is missing", {}],
    ["is not what it should be", { duration: "long", key: 3, mode: "dorian" }],
  ])("gives null for what %s", (_case, payload) => {
    const values = Object.values(parseTrackInfo(payload));
    expect(values).toEqual(Array.from({ length: 9 }, () => null));
  });
});
