import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localSeconds, seasonalWrap } from "../../tests/fixtures/seasonalWrap";
import {
  approximateHours,
  listeningChange,
  wrapDateRange,
  wrapDays,
  wrapMonths,
  wrapYear,
} from "./statistics_wrap";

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

describe("wrapDateRange", () => {
  // the dash is set between thin spaces in some versions of the locale data
  const range = (locale: string) =>
    wrapDateRange(winter(), locale).replace(/\s/g, " ");

  it("runs from the first to the last day, across the turn of the year", () => {
    expect(range("en-GB")).toBe("1 Dec 2026 – 28 Feb 2027");
  });

  it("writes them in the given language", () => {
    expect(range("de-DE")).toBe("1. Dez. 2026 – 28. Feb. 2027");
  });
});

describe("wrapYear", () => {
  it("is the year of the last month", () => {
    expect(wrapYear(winter())).toBe(2027);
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

describe("listeningChange", () => {
  const withSeconds = (seconds: number) => ({
    ...winter(),
    total_listening_seconds: seconds,
  });

  it.each([
    { previous: 100_000, current: 134_000, change: 34 },
    { previous: 100_000, current: 88_000, change: -12 },
    { previous: 100_000, current: 100_400, change: 0 },
  ])(
    "is $change% from $previous to $current seconds",
    ({ previous, current, change }) => {
      expect(listeningChange(withSeconds(current), withSeconds(previous))).toBe(
        change,
      );
    },
  );

  it.each([
    ["the previous months", 100_000, 0],
    ["these months", 0, 100_000],
  ])("is undefined when %s have no hours", (_, current, previous) => {
    expect(
      listeningChange(withSeconds(current), withSeconds(previous)),
    ).toBeUndefined();
  });
});
