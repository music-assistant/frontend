import { $t } from "@/plugins/i18n";
import { formatCount } from "./statistics_format";

/** A play count in words, such as "1,612 plays". */
export function playsLabel(count: number, locale: string): string {
  return $t("statistics_plays", count, {
    named: { count: formatCount(count, locale) },
  });
}
