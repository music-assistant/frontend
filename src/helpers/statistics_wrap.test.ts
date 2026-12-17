import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localSeconds, seasonalWrap } from "../../tests/fixtures/seasonalWrap";
import { approximateHours, wrapDays, wrapMonths } from "./statistics_wrap";

// a time zone away from UTC, where a local midnight falls on another UTC day
beforeEach(() => {
  vi.stubEnv("TZ", "Europe/Paris");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// December to February, bounded by local midnights as the server sends them
const winter = () => seasonalWrap().summary;

describe("wrapMonths", () => {
  it("names the first and the last month, across the turn of the year", () => {
    expect(wrapMonths(winter(), "en-GB")).toEqual({
      first: "Dec",
      last: "Feb",
    });
  });

  it("names them in the given language", () => {
    expect(wrapMonths(winter(), "de-DE")).toEqual({
      first: "Dez",
      last: "Feb",
    });
  });
});

describe("wrapDays", () => {
  it("counts the days of the months", () => {
    expect(wrapDays(winter())).toBe(90);
  });

  it("counts whole days across a daylight saving change", () => {
    // the clocks go forward on the last Sunday of March
    const spring = {
      ...winter(),
      period_start: localSeconds(2027, 2, 1),
      period_end: localSeconds(2027, 5, 1),
    };
    expect(wrapDays(spring)).toBe(92);
  });
});

describe("approximateHours", () => {
  it.each([
    { seconds: 338_400, hours: 94 },
    { seconds: 339_000, hours: 94 },
    { seconds: 340_200, hours: 95 },
  ])("rounds $seconds seconds to $hours hours", ({ seconds, hours }) => {
    expect(approximateHours(seconds)).toBe(hours);
  });
});
