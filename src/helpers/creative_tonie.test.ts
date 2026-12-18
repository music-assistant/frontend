import type {
  CreativeTonie,
  CreativeTonieDraftEntry,
} from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import {
  draftFits,
  draftSeconds,
  fillPercent,
  fittingTempo,
  isSaving,
  keyRange,
  moveKeys,
  tempoPercent,
} from "./creative_tonie";

const keys = (entries: { key: string }[]) => entries.map((e) => e.key);
const list = [{ key: "a" }, { key: "b" }, { key: "c" }, { key: "d" }];

function entry(key: string, seconds: number): CreativeTonieDraftEntry {
  return {
    key,
    type: "chapter",
    title: key,
    sub: "",
    seconds,
    image: null,
    transcoding: false,
  };
}

function tonie(overrides: Partial<CreativeTonie> = {}): CreativeTonie {
  return {
    key: "hh/t",
    name: "Lion",
    image: null,
    seconds_present: 0,
    seconds_max: 600,
    seconds_converting: 0,
    chapters_max: 2,
    transcoding: false,
    dirty: false,
    job: null,
    ...overrides,
  };
}

describe("moveKeys", () => {
  it("moves one entry up and down", () => {
    expect(keys(moveKeys(list, new Set(["c"]), -1))).toEqual([
      "a",
      "c",
      "b",
      "d",
    ]);
    expect(keys(moveKeys(list, new Set(["a"]), 1))).toEqual([
      "b",
      "a",
      "c",
      "d",
    ]);
  });

  it("moves a selection that is not next to each other", () => {
    expect(keys(moveKeys(list, new Set(["b", "d"]), -1))).toEqual([
      "b",
      "a",
      "d",
      "c",
    ]);
  });

  it("keeps a selection at the edge and closes up the rest", () => {
    expect(keys(moveKeys(list, new Set(["a", "c"]), -1))).toEqual([
      "a",
      "c",
      "b",
      "d",
    ]);
    expect(keys(moveKeys(list, new Set(["d"]), 1))).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });
});

describe("keyRange", () => {
  it("returns the keys between two entries in either direction", () => {
    expect(keyRange(list, "b", "d")).toEqual(["b", "c", "d"]);
    expect(keyRange(list, "c", "a")).toEqual(["a", "b", "c"]);
    expect(keyRange(list, "x", "b")).toEqual(["b"]);
  });
});

describe("capacity", () => {
  it("adds up the playing time and the fill", () => {
    const entries = [entry("a", 120), entry("b", 180)];
    expect(draftSeconds(entries)).toBe(300);
    expect(fillPercent(300, tonie())).toBe(50);
    expect(draftFits(entries, tonie())).toBe(true);
  });

  it("does not fit when too long or with too many chapters", () => {
    expect(draftFits([entry("a", 700)], tonie())).toBe(false);
    expect(
      draftFits([entry("a", 1), entry("b", 1), entry("c", 1)], tonie()),
    ).toBe(false);
  });
});

describe("isSaving", () => {
  it("is true while a save is queued or running", () => {
    const job = { step: "", done: 0, total: 1, error: null };
    expect(isSaving(tonie({ job: { ...job, state: "running" } }))).toBe(true);
    expect(isSaving(tonie({ job: { ...job, state: "done" } }))).toBe(false);
    expect(isSaving(undefined)).toBe(false);
  });
});

describe("tempo", () => {
  const added = (key: string, seconds: number) => ({
    ...entry(key, seconds),
    type: "new" as const,
  });

  it("shortens only the new tracks", () => {
    expect(draftSeconds([entry("a", 100), added("b", 110)], 1.1)).toBeCloseTo(
      200,
    );
  });

  it("suggests the smallest tempo that fits", () => {
    const big = tonie({ seconds_max: 5400, chapters_max: 99 });
    // 95 minutes of new tracks on a 90 minute tonie: 6 % faster
    expect(fittingTempo([added("a", 5700)], big, 1.15)).toBe(1.06);
    expect(fittingTempo([added("a", 3000)], big, 1.15)).toBe(1);
    expect(fittingTempo([added("a", 7000)], big, 1.15)).toBeNull();
    // the chapters already on the tonie keep their length
    expect(fittingTempo([entry("k", 5400), added("a", 60)], big, 1.15)).toBe(
      null,
    );
  });

  it("shows a tempo as percent", () => {
    expect(tempoPercent(1.06)).toBe(6);
    expect(tempoPercent(1)).toBe(0);
  });
});
