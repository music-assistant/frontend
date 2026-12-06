import { canonicalizeLocale, i18n } from "@/plugins/i18n";

/** "2.1s" style answer time. */
export function formatAnswerSeconds(seconds: number): string {
  return new Intl.NumberFormat(canonicalizeLocale(i18n.global.locale.value), {
    style: "unit",
    unit: "second",
    unitDisplay: "narrow",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(seconds);
}
