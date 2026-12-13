import { onScopeDispose, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { commandErrorMessage, unlessGone } from "@/helpers/room_correction";
import { api, ConnectionState } from "@/plugins/api";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { serverClient } from "./serverClient";
import type { RoomCorrectionSession } from "./types";

/** The session of a player that has not ended, null when it has none. */
export function useRunningSession(playerId: () => string) {
  const running = ref<RoomCorrectionSession | null>(null);
  let unsubscribe: (() => void) | undefined;
  let loads = 0;
  let shown = 0;

  async function load() {
    const current = ++loads;
    try {
      const [first] = await serverClient.list(playerId());
      // an answer to an older load can arrive after a newer one
      if (current < shown) return;
      shown = current;
      running.value = first ?? null;
    } catch (err) {
      toast.error(commandErrorMessage(err));
    }
  }

  watch(
    playerId,
    async (player) => {
      unsubscribe?.();
      // a session that started, ended or got its result changes the card, level updates do not
      unsubscribe = serverClient.subscribePlayer(player, (session) => {
        const known = running.value;
        if (
          known?.session_id === session.session_id &&
          known.state === session.state
        ) {
          return;
        }
        void load();
      });
      await load();
    },
    { immediate: true },
  );

  // events sent while the connection was down are lost
  watch(
    () => api.state.value === ConnectionState.INITIALIZED,
    (connected) => {
      if (connected) void load();
    },
  );

  onScopeDispose(() => unsubscribe?.());

  return running;
}

/** Asks before dropping a player's unsaved result, then drops it. */
export function confirmDiscard(
  session: Pick<RoomCorrectionSession, "session_id">,
) {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.result.discard_title"),
    message: $t("room_correction.unsaved.discard_text"),
    confirmLabel: $t("room_correction.unsaved.discard"),
    onConfirm: async () => {
      try {
        await unlessGone(serverClient.discard(session.session_id));
        toast.success($t("room_correction.unsaved.discarded"));
      } catch (err) {
        toast.error(commandErrorMessage(err));
      }
    },
  });
}
