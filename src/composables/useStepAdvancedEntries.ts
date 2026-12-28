import { useShowAdvancedSettings } from "@/composables/useShowAdvancedSettings";
import {
  hasAdvancedEntries,
  VALUELESS_ENTRY_TYPES,
} from "@/helpers/config_entry_ui";
import type { ConfigEntry } from "@/plugins/api/interfaces";
import { computed, ref, type Ref } from "vue";

/**
 * Tucks the advanced entries of a setup step away until the user asks for them,
 * but for the ones the step can not go on without.
 *
 * @param entries The entries of the step, with the values on the form.
 * @param errors The errors the server returned for the step, by entry key.
 */
export function useStepAdvancedEntries(
  entries: Ref<ConfigEntry[]>,
  errors: () => Record<string, string> | undefined,
) {
  const {
    showAdvancedSettings,
    setShowAdvancedSettings,
    resetShowAdvancedSettings,
  } = useShowAdvancedSettings();

  // the advanced entries that show whatever the choice. Picked when a step starts and
  // when the toggle goes off, not while typing: a field must not go away once filled in
  const keptShown = ref(new Set<string>());

  const needsUser = (entry: ConfigEntry) => {
    if (errors()?.[entry.key]) return true;
    if (!entry.required || VALUELESS_ENTRY_TYPES.includes(entry.type)) {
      return false;
    }
    // a form starts out with the defaults, so an empty value was emptied or never had one
    return entry.value == null || entry.value === "";
  };

  /**
   * Pick the advanced entries of the step that need the user.
   *
   * @param sameStep Whether the step is served again, so what showed keeps showing.
   */
  const keepNeededShown = (sameStep: boolean) => {
    const needed = entries.value
      .filter((entry) => entry.advanced && needsUser(entry))
      .map((entry) => entry.key);
    keptShown.value = new Set([
      ...(sameStep ? keptShown.value : []),
      ...needed,
    ]);
  };

  const isTuckedAway = (entry: ConfigEntry) =>
    !!entry.advanced &&
    !showAdvancedSettings.value &&
    !keptShown.value.has(entry.key);

  const showAdvancedToggle = computed(() =>
    hasAdvancedEntries(
      entries.value.filter((entry) => !keptShown.value.has(entry.key)),
    ),
  );

  const onToggleAdvanced = (show: boolean) => {
    if (!show) keepNeededShown(true);
    setShowAdvancedSettings(show);
  };

  return {
    showAdvancedSettings,
    showAdvancedToggle,
    onToggleAdvanced,
    resetShowAdvancedSettings,
    keepNeededShown,
    isTuckedAway,
  };
}
