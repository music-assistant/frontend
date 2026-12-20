import { $t } from "@/plugins/i18n";
import { DAYS_PER_WEEK } from "./statistics_activity";

// any Monday, so the weekday names start the week the way the server does
const REFERENCE_MONDAY = Date.UTC(2024, 0, 1);
const MS_PER_DAY = 86_400_000;
const MAX_AVERAGE_FRACTION_DIGITS = 1;
// from here on a decimal adds noise rather than information
const WHOLE_AVERAGE_FROM = 10;

/** A count for display, grouped the locale's way. */
export function formatCount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** A listening time, such as "45 min" or "3 h 5 min". */
export function formatListeningDuration(
  minutes: number,
  locale: string,
): string {
  const rounded = Math.round(minutes);
  if (rounded < 60) {
    return $t("statistics_minutes", rounded, {
      named: { count: formatCount(rounded, locale) },
    });
  }
  return $t("statistics_hours_minutes", {
    hours: formatCount(Math.floor(rounded / 60), locale),
    minutes: rounded % 60,
  });
}

/** An average with one decimal below 10, so 4.25 reads as 4.3 and 43.4 as 43. */
export function formatAverage(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits:
      value >= WHOLE_AVERAGE_FROM ? 0 : MAX_AVERAGE_FRACTION_DIGITS,
  }).format(value);
}

/** An hour of the day (0-23) as a clock time, such as 21:00 or 9 PM. */
export function formatHour(hour: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2024, 0, 1, hour)));
}

/** An hour without minutes, such as "6 AM" or "06", for narrow axes. */
export function formatShortHour(hour: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2024, 0, 1, hour)));
}

/** Weekday names, Monday first, in the given style. */
export function weekdayNames(
  locale: string,
  style: "short" | "long" = "short",
): string[] {
  const formatter = new Intl.DateTimeFormat(locale, {
    weekday: style,
    timeZone: "UTC",
  });
  return Array.from({ length: DAYS_PER_WEEK }, (_, weekday) =>
    formatter.format(new Date(REFERENCE_MONDAY + weekday * MS_PER_DAY)),
  );
}
