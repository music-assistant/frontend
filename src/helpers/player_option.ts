import { PlayerOption, PlayerOptionType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";

export type PlayerOptionKind =
  "select" | "boolean" | "slider" | "number" | "text";

/** The control a settable player option is edited with. */
export function playerOptionKind(option: PlayerOption): PlayerOptionKind {
  if (option.options?.length) return "select";
  if (option.type === PlayerOptionType.BOOLEAN) return "boolean";
  if (option.type === PlayerOptionType.STRING) return "text";
  const hasRange =
    option.min_value !== null &&
    option.max_value !== null &&
    option.step !== null;
  return hasRange ? "slider" : "number";
}

/** The value of a player option as text, for showing a read-only option. */
export function formatPlayerOptionValue(option: PlayerOption): string {
  const entry = option.options?.find((item) => item.value === option.value);
  if (entry) return entry.name;
  if (typeof option.value === "boolean") {
    return option.value ? $t("on") : $t("off");
  }
  return String(option.value);
}
