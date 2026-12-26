import { advancedOptionKeys } from "@/helpers/room_correction";
import { computed, type Ref } from "vue";
import type {
  RoomCorrectionOption,
  RoomCorrectionOptions,
  RoomCorrectionResult,
  RoomCorrectionVariant,
} from "./types";

/** The advanced settings of a result and how many of them differ from the recommended ones. */
export function useAdvancedSettings(
  result: () => Pick<
    RoomCorrectionResult,
    "available_options" | "default_options" | "recommended"
  >,
  options: () => RoomCorrectionOptions,
  variant: Ref<RoomCorrectionVariant>,
  apply: (
    changes: RoomCorrectionOptions,
    variant: RoomCorrectionVariant,
  ) => void,
) {
  // only the options the result offers now count, and the precision steps count as one setting
  const changed = computed(
    () =>
      changes(options(), result()).length +
      (variant.value === result().recommended ? 0 : 1),
  );
  const atDefaults = computed(() => changed.value === 0);

  function reset() {
    const target = result().default_options;
    apply(
      Object.fromEntries(
        changes(options(), result()).map((key) => [key, target[key]]),
      ),
      result().recommended,
    );
  }

  return { changed, atDefaults, reset };
}

function changes(
  from: RoomCorrectionOptions,
  result: Pick<RoomCorrectionResult, "available_options" | "default_options">,
): RoomCorrectionOption[] {
  return advancedOptionKeys(result).filter(
    (key) =>
      key in result.default_options &&
      from[key] !== result.default_options[key],
  );
}
