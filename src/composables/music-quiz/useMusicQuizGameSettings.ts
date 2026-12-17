import { $t } from "@/plugins/i18n";
import { computed, ref, toValue, watch, type MaybeRefOrGetter } from "vue";

/**
 * The host's Settings button. With a game running it opens that game's
 * settings sheet (the plugin settings are one tap further); without one it
 * goes straight to the plugin settings.
 */
export function useMusicQuizGameSettings(
  hasGame: MaybeRefOrGetter<boolean>,
  goToPluginSettings: () => void,
) {
  const showGameSettingsSheet = ref(false);
  const showGameSettings = computed(() => toValue(hasGame));
  // The sheet unmounts with its game; it shouldn't open by itself for the next.
  watch(showGameSettings, (shown) => {
    if (!shown) showGameSettingsSheet.value = false;
  });
  const settingsLabel = computed(() =>
    showGameSettings.value
      ? $t("providers.music_quiz.game_settings_title")
      : $t("providers.music_quiz.settings"),
  );

  function openSettings() {
    if (showGameSettings.value) {
      showGameSettingsSheet.value = true;
    } else {
      goToPluginSettings();
    }
  }

  return {
    showGameSettings,
    showGameSettingsSheet,
    settingsLabel,
    openSettings,
  };
}
