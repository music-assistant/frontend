import { $t } from "@/plugins/i18n";
import { formatCount } from "./statistics_format";

const SECONDS_PER_MINUTE = 60;

/** A play count in words, such as "1,612 plays". */
export function playsLabel(count: number, locale: string): string {
  return $t("statistics_plays", count, {
    named: { count: formatCount(count, locale) },
  });
}

/** Listening time in whole minutes, such as "812 min". */
export function minutesLabel(seconds: number, locale: string): string {
  const minutes = Math.round(seconds / SECONDS_PER_MINUTE);
  return $t("statistics_minutes", minutes, {
    named: { count: formatCount(minutes, locale) },
  });
}
