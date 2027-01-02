import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatAverage,
  formatCount,
  formatDate,
  formatHour,
  formatShortHour,
  weekdayNames,
} from "./statistics_format";

describe("formatCount", () => {
  it("groups thousands the locale's way", () => {
    expect(formatCount(1234, "en-GB")).toBe("1,234");
    expect(formatCount(1234, "de-DE")).toBe("1.234");
  });
});

describe("formatAverage", () => {
  it("keeps at most one decimal", () => {
    expect(formatAverage(4.25, "en-GB")).toBe("4.3");
    expect(formatAverage(4, "en-GB")).toBe("4");
    expect(formatAverage(0.04, "en-GB")).toBe("0");
  });

  it("rounds averages of 10 and more to whole numbers", () => {
    expect(formatAverage(43.4, "en-GB")).toBe("43");
    expect(formatAverage(9.96, "en-GB")).toBe("10");
    expect(formatAverage(1234.5, "en-GB")).toBe("1,235");
  });
});

describe("formatHour", () => {
  it("formats an hour as a clock time", () => {
    expect(formatHour(21, "en-GB")).toBe("21:00");
    expect(formatHour(0, "en-GB")).toBe("00:00");
    expect(formatHour(21, "en-US")).toBe("09:00 PM");
  });
});

describe("formatShortHour", () => {
  it("formats an hour without minutes", () => {
    expect(formatShortHour(21, "en-GB")).toBe("21");
    expect(formatShortHour(0, "en-US")).toBe("12 AM");
  });
});

describe("formatDate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["America/New_York", "en-GB", "2 Jan 2026"],
    ["Europe/Amsterdam", "en-US", "Jan 3, 2026"],
  ])("formats epoch seconds as the date in %s", (timeZone, locale, date) => {
    vi.stubEnv("TZ", timeZone);
    expect(formatDate(Date.UTC(2026, 0, 3, 2) / 1000, locale)).toBe(date);
  });
});

describe("weekdayNames", () => {
  it("starts on Monday", () => {
    expect(weekdayNames("en-GB")).toEqual([
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun",
    ]);
    expect(weekdayNames("en-GB", "long")[6]).toBe("Sunday");
  });
});
