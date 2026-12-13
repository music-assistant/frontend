import { saveDeviceSetting } from "@/helpers/device_settings";
import { isSelectablePlayer } from "@/helpers/players";
import { api } from "@/plugins/api";
import { authManager } from "@/plugins/auth";
import { companionMode } from "@/plugins/companion";
import { $t } from "@/plugins/i18n";
import { WEB_PLAYER_ENABLED, webPlayer } from "@/plugins/web_player";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { toast } from "vue-sonner";

// how long to wait for this browser's web player to register as a player
const WEB_PLAYER_CONNECT_TIMEOUT_MS = 20_000;

/**
 * The offer to play audio in this browser, made until the user answers it.
 *
 * Accepting it turns the web player on and hands its player to `select` once
 * that has registered.
 */
export function useWebPlayerPrompt(select: (playerId: string) => void) {
  const enabling = ref(false);
  let stopWaiting: (() => void) | null = null;

  const visible = computed(
    () =>
      enabling.value ||
      (webPlayer.enabled === null &&
        // the companion app plays through its own player
        !companionMode.value &&
        // a display never plays audio itself
        !authManager.isDashboardViewer()),
  );

  // this browser's player, once it is one to play on
  const registeredPlayerId = computed(() => {
    const playerId = webPlayer.player_id;
    return playerId && isSelectablePlayer(api.players[playerId])
      ? playerId
      : null;
  });

  /**
   * Turn on this browser's web player and select it once it has registered.
   */
  function enable() {
    if (enabling.value) return;
    enabling.value = true;
    saveDeviceSetting(WEB_PLAYER_ENABLED, "true");

    const stopSelect = watch(registeredPlayerId, (playerId) => {
      if (!playerId) return;
      select(playerId);
      finishEnabling();
    });
    const timeout = window.setTimeout(() => {
      finishEnabling();
      toast.error($t("player_select.web_player_failed"));
    }, WEB_PLAYER_CONNECT_TIMEOUT_MS);
    stopWaiting = () => {
      stopSelect();
      window.clearTimeout(timeout);
    };
  }

  /**
   * Keep this browser's web player off and stop offering it.
   */
  function decline() {
    saveDeviceSetting(WEB_PLAYER_ENABLED, "false");
  }

  function finishEnabling() {
    stopWaiting?.();
    stopWaiting = null;
    enabling.value = false;
  }

  onBeforeUnmount(finishEnabling);

  return {
    visible,
    enabling,
    enable,
    decline,
    // lets a player the user picks while waiting win over this device
    cancelSelect: finishEnabling,
  };
}
