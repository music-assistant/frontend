import type { StatisticsListeningSummary } from "@/plugins/api/interfaces";

const SECONDS_PER_HOUR = 3_600;
const SECONDS_PER_DAY = 86_400;
const MS_PER_SECOND = 1_000;

export interface WrapMonths {
  first: string;
  last: string;
}

/** The short names of the first and last month of a wrap, such as Dec and Feb. */
export function wrapMonths(
  summary: StatisticsListeningSummary,
  locale: string,
): WrapMonths {
  // the server bounds the months in the browser's timezone, so they are read in it too
  const formatter = new Intl.DateTimeFormat(locale, { month: "short" });
  return {
    first: formatter.format(new Date(summary.period_start * MS_PER_SECOND)),
    // the end is exclusive: the first moment after the last month
    last: formatter.format(new Date(summary.period_end * MS_PER_SECOND - 1)),
  };
}

/** The number of days a wrap covers. */
export function wrapDays(summary: StatisticsListeningSummary): number {
  // rounded, as a daylight saving change makes one day an hour shorter or longer
  return Math.round(
    (summary.period_end - summary.period_start) / SECONDS_PER_DAY,
  );
}

/** Listening time as whole hours, for "about 94 hours". */
export function approximateHours(seconds: number): number {
  return Math.round(seconds / SECONDS_PER_HOUR);
}

/**
 * The change in listening time from `previous` to `current` as a whole
 * percentage, such as 34 or -12; undefined when either has no hours to compare.
 */
export function listeningChange(
  current: StatisticsListeningSummary,
  previous: StatisticsListeningSummary,
): number | undefined {
  const seconds = current.total_listening_seconds;
  const previousSeconds = previous.total_listening_seconds;
  if (!approximateHours(seconds) || !approximateHours(previousSeconds)) {
    return undefined;
  }
  return Math.round((seconds / previousSeconds - 1) * 100);
}
