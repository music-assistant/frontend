import { setUserPreference } from "@/composables/userPreferences";
import { expertModeSetting } from "@/helpers/expert_mode";
import { computed, ref } from "vue";

const ADVANCED_SETTINGS_PREFERENCE = "settings.showAdvancedSettings";

/**
 * Whether a settings form shows its advanced entries: one choice for every form,
 * kept on the user's profile. Until it is made, they show in expert mode.
 */
export function useShowAdvancedSettings() {
  // what was chosen here, which holds for this form even when the profile could not
  // be updated
  const choice = ref<boolean>();

  const showAdvancedSettings = computed(
    () => choice.value ?? expertModeSetting(ADVANCED_SETTINGS_PREFERENCE),
  );

  const setShowAdvancedSettings = (show: boolean) => {
    choice.value = show;
    void setUserPreference(ADVANCED_SETTINGS_PREFERENCE, show);
  };

  /** Go back to the choice on the profile, for a form that starts anew. */
  const resetShowAdvancedSettings = () => {
    choice.value = undefined;
  };

  return {
    showAdvancedSettings,
    setShowAdvancedSettings,
    resetShowAdvancedSettings,
  };
}
