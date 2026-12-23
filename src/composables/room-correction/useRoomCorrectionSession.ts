import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useEventListener } from "@vueuse/core";
import { toast } from "vue-sonner";
import {
  commandErrorCode,
  commandErrorMessage,
  ENDED_STATES,
} from "@/helpers/room_correction";
import api, { ConnectionLostError, ConnectionState } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { serverClient } from "./serverClient";
import type {
  RoomCorrectionSession,
  RoomCorrectionStartOptions,
  RoomCorrectionState,
  RoomCorrectionVariant,
} from "./types";

export type SessionRun = (
  action: () => Promise<unknown>,
  options?: { markBusy?: boolean },
) => Promise<boolean>;

/** One room correction session of a player: its live state, and how it starts and ends. */
export function useRoomCorrectionSession(playerId: () => string) {
  const session = ref<RoomCorrectionSession | null>(null);
  // commands may overlap, so busy lasts until the last one is done
  const running = ref(0);
  const busy = computed(() => running.value > 0);
  // why the server refused to start or open a session
  const refusal = ref<string | null>(null);

  let unsubscribe: (() => void) | undefined;
  let unmounted = false;
  let ending = false;

  // Resolves to false when the command failed, after telling the user why.
  const run: SessionRun = async (action, { markBusy = true } = {}) => {
    if (markBusy) running.value++;
    const before = session.value;
    try {
      await action();
      return true;
    } catch (err) {
      // the app itself tells when the connection is lost
      if (err instanceof ConnectionLostError) return false;
      const code = commandErrorCode(err);
      // another device moved the session on first, and its event shows where to
      const overtaken =
        code === "invalid_state" && session.value?.state !== before?.state;
      if (code === "unknown_session") {
        // the session the command was for is gone, and this page may have left it already
        if (before && session.value?.session_id === before.session_id) retire();
      } else if (!overtaken) toast.error(commandErrorMessage(err));
      return false;
    } finally {
      if (markBusy) running.value--;
    }
  };

  function watchSession(sessionId: string) {
    unsubscribe?.();
    unsubscribe = serverClient.subscribe(sessionId, (updated) => {
      // the wizard shows a session ended elsewhere, never its own ending
      if (ending && ENDED_STATES.has(updated.state)) return;
      session.value = updated;
    });
  }

  function stopWatching() {
    unsubscribe?.();
    unsubscribe = undefined;
  }

  // the server forgets a session once it ends or restarts
  function retire() {
    stopWatching();
    if (!session.value) return;
    session.value = {
      ...session.value,
      state: "cancelled",
      error: "unknown_session",
    };
  }

  /** Starts a session, resolving to whether the player already has one. */
  async function start(
    options: RoomCorrectionStartOptions,
    replace = false,
  ): Promise<boolean> {
    running.value++;
    refusal.value = null;
    try {
      const started = await serverClient.start(playerId(), options, replace);
      if (unmounted) release(started);
      else {
        watchSession(started.session_id);
        session.value = started;
      }
      return false;
    } catch (err) {
      const existing = existingSessionId(err);
      if (!existing) refusal.value = commandErrorMessage(err);
      return !!existing;
    } finally {
      running.value--;
    }
  }

  /** Ends the session and drops its result. */
  const discard = () => end((id) => serverClient.discard(id));

  /** Ends a session that still measures, which gives the player back as it was. */
  const cancel = () => end((id) => serverClient.cancel(id));

  async function end(command: (sessionId: string) => Promise<void>) {
    const current = session.value;
    if (!current) return;
    ending = true;
    const ended = await run(() => unlessGone(command(current.session_id)));
    ending = false;
    if (!ended) return;
    stopWatching();
    session.value = null;
  }

  // leaving cancels a measurement and drops a result
  function release(current: RoomCorrectionSession) {
    if (ENDED_STATES.has(current.state)) return;
    const id = current.session_id;
    const end =
      current.state === "result" ? serverClient.discard : serverClient.cancel;
    void run(() => unlessGone(end(id)), { markBusy: false });
  }

  /** Saves a version as a profile. Null lets the server name it. */
  async function save(variant: RoomCorrectionVariant, name: string | null) {
    const current = session.value;
    if (!current) return false;
    const answered = await run(async () => {
      const profile = await serverClient.saveProfile(
        current.session_id,
        variant,
        name,
      );
      toast.success($t("room_correction.save.saved", [profile.name]));
    });
    // the server stores the profile also when playback failed to follow the save
    const saved = answered || session.value?.state === "applied";
    if (saved && session.value) {
      stopWatching();
      session.value = { ...session.value, state: "applied" };
    }
    return saved;
  }

  // events sent while the connection was down are lost
  watch(
    () => api.state.value === ConnectionState.INITIALIZED,
    async (connected) => {
      const current = session.value;
      if (!connected || !current || !unsubscribe) return;
      // the server forgets an ended session, and its last state stays on screen
      if (ENDED_STATES.has(current.state)) return;
      await run(
        async () => {
          const fresh = await serverClient.get(current.session_id);
          if (session.value === current) session.value = fresh;
        },
        { markBusy: false },
      );
    },
  );

  // Closing or reloading the tab unmounts nothing. The server would go on playing an unsaved
  // version, or start one with the next music, until the session was idle for a while.
  useEventListener(window, "pagehide", () => {
    if (session.value?.state !== "result") return;
    // an unknown version is a blind comparison, which would lose its answers instead of going on after a reload
    if (session.value.preview === "unknown") return;
    // the answer finds no page to show a failure on
    serverClient.preview(session.value.session_id, null).catch(() => {});
  });

  onBeforeUnmount(() => {
    unmounted = true;
    stopWatching();
    if (session.value) release(session.value);
  });

  return {
    session,
    busy,
    refusal,
    run,
    start,
    cancel,
    discard,
    save,
  };
}

/** Asks before a new session replaces the one the player has. */
export function confirmReplace(replace: () => void) {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.running.replace_title"),
    message: $t("room_correction.running.replace_text"),
    confirmLabel: $t("room_correction.running.replace"),
    onConfirm: replace,
  });
}

// a server restart forgets the session, so nothing is left to end
async function unlessGone(ending: Promise<unknown>) {
  try {
    await ending;
  } catch (err) {
    if (commandErrorCode(err) !== "unknown_session") throw err;
  }
}

function existingSessionId(err: unknown): string | null {
  if (!(err instanceof ApiCommandError)) return null;
  const sessionId = err.data?.session_id;
  return err.data?.code === "session_exists" && typeof sessionId === "string"
    ? sessionId
    : null;
}
