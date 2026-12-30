import { formatCount } from "@/helpers/statistics_format";
import { canonicalizeLocale, i18n } from "@/plugins/i18n";

/** A number grouped for the app's language, such as 17.878 in Dutch. */
export function formatNumber(value: number): string {
  return formatCount(value, canonicalizeLocale(i18n.global.locale.value));
}
