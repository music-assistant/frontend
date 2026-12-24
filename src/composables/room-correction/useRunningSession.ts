import { onScopeDispose, ref, watch } from "vue";
import { toast } from "vue-sonner";
import {
  commandErrorMessage,
  ENDED_STATES,
  unlessGone,
  withKeptRecordings,
} from "@/helpers/room_correction";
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
  // counts the updates of the shown session, since a list's answer can be older than one
  let updates = 0;

  async function load() {
    const current = ++loads;
    const seen = updates;
    try {
      const [first] = await serverClient.list(playerId());
      // an answer to an older load can arrive after a newer one
      if (current < shown) return;
      shown = current;
      const same = first?.session_id === running.value?.session_id;
      if (same && updates !== seen) return;
      running.value = first ?? null;
    } catch (err) {
      toast.error(commandErrorMessage(err));
    }
  }

  watch(
    playerId,
    async (player) => {
      unsubscribe?.();
      // a session that started or ended changes which one there is, its other updates do not
      unsubscribe = serverClient.subscribePlayer(player, (session) => {
        if (
          running.value?.session_id === session.session_id &&
          !ENDED_STATES.has(session.state)
        ) {
          updates++;
          running.value = session;
        } else void load();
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

/** Asks before dropping a player's unsaved result or unsaved changes, then drops them. */
export function confirmDiscard(
  session: Pick<
    RoomCorrectionSession,
    "session_id" | "profile_id" | "recordings_kept"
  >,
  discarded?: () => void,
) {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t(
      session.profile_id
        ? "room_correction.unsaved.discard_title_adjust"
        : "room_correction.result.discard_title",
    ),
    message: withKeptRecordings(
      $t(
        session.profile_id
          ? "room_correction.unsaved.discard_text_adjust"
          : "room_correction.unsaved.discard_text",
      ),
      session,
    ),
    confirmLabel: $t("room_correction.unsaved.discard"),
    onConfirm: async () => {
      try {
        await unlessGone(serverClient.discard(session.session_id));
        toast.success(
          $t(
            session.profile_id
              ? "room_correction.unsaved.discarded_adjust"
              : "room_correction.unsaved.discarded",
          ),
        );
        discarded?.();
      } catch (err) {
        toast.error(commandErrorMessage(err));
      }
    },
  });
}
