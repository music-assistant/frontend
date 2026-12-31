import { describe, expect, it } from "vitest";
import { parseVisualizerBinary } from "./binaryFrames";

function makeFrame(
  frameType: number,
  timestampUs: bigint,
  payload: number[],
): ArrayBuffer {
  const buffer = new ArrayBuffer(9 + payload.length);
  const view = new DataView(buffer);
  view.setUint8(0, frameType);
  view.setBigInt64(1, timestampUs, false);
  new Uint8Array(buffer, 9).set(payload);
  return buffer;
}

describe("parseVisualizerBinary", () => {
  it("parses a waveform frame", () => {
    const samples = [0, 64, 128, 192];
    const frame = parseVisualizerBinary(makeFrame(22, 1_234_000n, samples), 4);
    expect(frame).not.toBeNull();
    expect(frame!.kind).toBe("waveform");
    expect(frame!.timestampUs).toBe(1_234_000);
    if (frame!.kind === "waveform") {
      expect(Array.from(frame!.samples)).toEqual(samples);
    }
  });

  it("handles timestamps beyond 2^31", () => {
    const bigTs = 4_599_411_068_751n;
    const frame = parseVisualizerBinary(makeFrame(22, bigTs, [128, 128]), 2);
    expect(frame!.timestampUs).toBe(Number(bigTs));
  });

  it("rejects waveform frames with wrong sample count", () => {
    expect(
      parseVisualizerBinary(makeFrame(22, 0n, [128, 128, 128]), 4),
    ).toBeNull();
  });

  it("parses beat frames with downbeat flag", () => {
    const downbeat = parseVisualizerBinary(makeFrame(17, 500n, [1]), 4);
    expect(downbeat).toMatchObject({
      kind: "beat",
      timestampUs: 500,
      isDownbeat: true,
    });
    const regular = parseVisualizerBinary(makeFrame(17, 501n, [0]), 4);
    expect(regular).toMatchObject({ kind: "beat", isDownbeat: false });
  });

  it("rejects beat frames with wrong payload length", () => {
    expect(parseVisualizerBinary(makeFrame(17, 0n, [1, 2]), 4)).toBeNull();
  });

  it("parses the levels of a spectrum frame, low to high", () => {
    const payload = Array.from({ length: 128 }, () => 0);
    payload.splice(0, 2, 0xff, 0xff);
    payload.splice(126, 2, 0x33, 0x33);
    const frame = parseVisualizerBinary(makeFrame(19, 700n, payload), 4);

    expect(frame).toMatchObject({ kind: "spectrum", timestampUs: 700 });
    if (frame?.kind !== "spectrum") return;
    expect(frame.levels).toHaveLength(64);
    expect(frame.levels[0]).toBe(1);
    expect(frame.levels[1]).toBe(0);
    expect(frame.levels[63]).toBeCloseTo(0.2, 5);
  });

  it("parses loudness on the scale of the spectrum", () => {
    expect(parseVisualizerBinary(makeFrame(16, 800n, [0x33, 0x33]), 4)).toEqual(
      { kind: "loudness", timestampUs: 800, level: 0.2 },
    );
  });

  it("parses the strength of a peak", () => {
    expect(parseVisualizerBinary(makeFrame(20, 900n, [51]), 4)).toEqual({
      kind: "peak",
      timestampUs: 900,
      strength: 0.2,
    });
  });

  it.each([
    ["spectrum", 19, 126],
    ["loudness", 16, 1],
    ["peak", 20, 2],
  ])("rejects a %s frame with a wrong payload length", (_kind, type, bytes) => {
    const payload = Array.from({ length: bytes }, () => 1);
    expect(parseVisualizerBinary(makeFrame(type, 0n, payload), 4)).toBeNull();
  });

  it("rejects unknown frame types and truncated headers", () => {
    expect(parseVisualizerBinary(makeFrame(99, 0n, [1]), 4)).toBeNull();
    expect(parseVisualizerBinary(new ArrayBuffer(4), 4)).toBeNull();
  });
});
