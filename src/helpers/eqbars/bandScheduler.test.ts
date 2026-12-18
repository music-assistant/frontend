import { describe, expect, it } from "vitest";
import { BandScheduler } from "./bandScheduler";

describe("BandScheduler", () => {
  it("returns null until a frame is due", () => {
    const scheduler = new BandScheduler();
    scheduler.push({ timestampUs: 1000, levels: [0.5] });
    expect(scheduler.pickAt(999)).toBeNull();
    expect(scheduler.pickAt(1000)?.levels).toEqual([0.5]);
  });

  it("consumes the picked frame so a repeated call reports nothing new", () => {
    const scheduler = new BandScheduler();
    scheduler.push({ timestampUs: 1000, levels: [0.5] });
    expect(scheduler.pickAt(1500)?.levels).toEqual([0.5]);
    // never returns the same frame twice: when the stream stalls, the
    // caller's freshness clock stops and its starvation handling engages
    expect(scheduler.pickAt(2000)).toBeNull();
    scheduler.push({ timestampUs: 2500, levels: [0.7] });
    expect(scheduler.pickAt(3000)?.levels).toEqual([0.7]);
  });

  it("picks the newest frame at or before now and drops older ones", () => {
    const scheduler = new BandScheduler();
    scheduler.push({ timestampUs: 1000, levels: [0.1] });
    scheduler.push({ timestampUs: 2000, levels: [0.2] });
    scheduler.push({ timestampUs: 3000, levels: [0.3] });
    expect(scheduler.pickAt(2500)?.levels).toEqual([0.2]);
    expect(scheduler.size).toBe(1);
    expect(scheduler.pickAt(5000)?.levels).toEqual([0.3]);
    expect(scheduler.size).toBe(0);
  });

  it("inserts out-of-order arrivals at the right position", () => {
    const scheduler = new BandScheduler();
    scheduler.push({ timestampUs: 3000, levels: [0.3] });
    scheduler.push({ timestampUs: 1000, levels: [0.1] });
    scheduler.push({ timestampUs: 2000, levels: [0.2] });
    expect(scheduler.pickAt(2500)?.levels).toEqual([0.2]);
  });

  it("evicts the oldest frames beyond capacity", () => {
    const scheduler = new BandScheduler(3);
    for (let i = 0; i < 5; i++) {
      scheduler.push({ timestampUs: (i + 1) * 1000, levels: [i] });
    }
    expect(scheduler.size).toBe(3);
    expect(scheduler.pickAt(1000)).toBeNull();
    expect(scheduler.newestTimestampUs).toBe(5000);
  });

  it("clears all frames", () => {
    const scheduler = new BandScheduler();
    scheduler.push({ timestampUs: 1000, levels: [0.5] });
    scheduler.clear();
    expect(scheduler.size).toBe(0);
    expect(scheduler.pickAt(2000)).toBeNull();
  });
});
