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
  // whether the user asked for the advanced entries of this step
  const revealed = ref(false);

  // the advanced entries that show whatever the choice. Picked when a step is served, not
  // while typing: a field must not go away once filled in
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
   * Tuck the advanced entries of the step away, but for those that need the user.
   *
   * @param sameStep Whether the step is served again, so what showed keeps showing.
   */
  const tuckAdvancedAway = (sameStep: boolean) => {
    if (!sameStep) revealed.value = false;
    const needed = entries.value
      .filter((entry) => entry.advanced && needsUser(entry))
      .map((entry) => entry.key);
    keptShown.value = new Set([
      ...(sameStep ? keptShown.value : []),
      ...needed,
    ]);
  };

  /** Show the advanced entries for as long as the step lasts. */
  const revealAdvanced = () => {
    revealed.value = true;
  };

  const isTuckedAway = (entry: ConfigEntry) =>
    !!entry.advanced && !revealed.value && !keptShown.value.has(entry.key);

  const hasTuckedAway = computed(() =>
    hasAdvancedEntries(entries.value.filter(isTuckedAway)),
  );

  return {
    hasTuckedAway,
    isTuckedAway,
    revealAdvanced,
    tuckAdvancedAway,
  };
}
