import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useEventListener } from "@vueuse/core";
import { toast } from "vue-sonner";
import {
  commandErrorCode,
  commandErrorMessage,
  ENDED_STATES,
  isUnsavedResult,
  withKeptRecordings,
  unlessGone,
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
  // quietWhenGone keeps a session the server forgot from being told as an error
  options?: { markBusy?: boolean; quietWhenGone?: boolean },
) => Promise<boolean>;

/** One room correction session of a player: its live state, and how it starts and ends. */
export function useRoomCorrectionSession(playerId: () => string) {
  const session = ref<RoomCorrectionSession | null>(null);
  // commands may overlap, so busy lasts until the last one is done
  const running = ref(0);
  const busy = computed(() => running.value > 0);
  // why the server refused to start or open a session
  const refusal = ref<string | null>(null);
  // leaving here leaves the session as it is on the server
  const detached = ref(false);

  let unsubscribe: (() => void) | undefined;
  let unmounted = false;
  let ending = false;
  // counts the session's events, since a command's answer can be older than one
  let events = 0;

  // Resolves to false when the command failed, after telling the user why.
  const run: SessionRun = async (
    action,
    { markBusy = true, quietWhenGone = false } = {},
  ) => {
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
        else if (!before && !quietWhenGone) {
          toast.error(commandErrorMessage(err));
        }
      } else if (!overtaken) toast.error(commandErrorMessage(err, playerId()));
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
      events++;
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

  /** Starts a session, resolving to the session the player already has when the server names one. */
  async function start(
    options: RoomCorrectionStartOptions,
    replace = false,
  ): Promise<string | null> {
    running.value++;
    refusal.value = null;
    detached.value = false;
    try {
      const started = await serverClient.start(playerId(), options, replace);
      if (unmounted) release(started);
      else {
        watchSession(started.session_id);
        session.value = started;
      }
      return null;
    } catch (err) {
      const existing = existingSessionId(err);
      if (!existing) refusal.value = commandErrorMessage(err, playerId());
      return existing;
    } finally {
      running.value--;
    }
  }

  async function open(sessionId: string, quietWhenGone: boolean) {
    refusal.value = null;
    const opened = await run(
      async () => {
        watchSession(sessionId);
        const seen = events;
        const fetched = await serverClient.get(sessionId);
        if (unmounted) {
          if (!detached.value) release(fetched);
        } else if (events === seen) {
          session.value = fetched;
        }
      },
      { quietWhenGone },
    );
    const current = session.value;
    // leaving ended the preview, so a result opened again plays its selected version
    if (
      opened &&
      !unmounted &&
      !detached.value &&
      current?.state === "result" &&
      current.result &&
      current.preview === null &&
      current.error !== "grouped_player"
    ) {
      const selected = current.result.selected;
      void run(() => serverClient.preview(sessionId, selected), {
        markBusy: false,
      });
    }
    return opened;
  }

  /** Opens this device's own session again, resolving to false when it is gone or the server refused. */
  function resume(sessionId: string) {
    detached.value = false;
    // the browser's Forward leads back to a result that ended since
    return open(sessionId, true);
  }

  /** Follows a session another device runs, resolving to false when the server refused. */
  function join(sessionId: string) {
    detached.value = true;
    return open(sessionId, false);
  }

  /** Opens a saved profile to adjust it, resolving to "unsaved" when the player's unsaved result comes first. */
  async function edit(profileId: string): Promise<boolean | "unsaved"> {
    running.value++;
    refusal.value = null;
    detached.value = false;
    try {
      const opened = await serverClient.editProfile(profileId);
      if (unmounted) release(opened);
      else {
        watchSession(opened.session_id);
        session.value = opened;
      }
      return true;
    } catch (err) {
      const code = commandErrorCode(err);
      refusal.value =
        code === "invalid_state"
          ? $t("room_correction.errors.invalid_state_adjust")
          : commandErrorMessage(err, playerId());
      return code === "unsaved_result" ? "unsaved" : false;
    } finally {
      running.value--;
    }
  }

  function detach() {
    detached.value = true;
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

  // leaving cancels a measurement, drops the changes of an adjusted profile and ends the preview of a result
  function release(current: RoomCorrectionSession) {
    if (ENDED_STATES.has(current.state)) return;
    const id = current.session_id;
    if (current.state !== "result") {
      void run(() => unlessGone(serverClient.cancel(id)), { markBusy: false });
    } else if (current.profile_id !== null) {
      void run(() => unlessGone(serverClient.discard(id)), { markBusy: false });
    } else {
      // the server previews a result on its own once music starts, so the preview ends also while none plays
      void run(() => unlessGone(serverClient.preview(id, null)), {
        markBusy: false,
      });
    }
  }

  /** Saves a version as a profile, or into the profile an adjust session changes. Null lets the server name it. */
  async function save(variant: RoomCorrectionVariant, name: string | null) {
    const current = session.value;
    if (!current) return false;
    const answered = await run(async () => {
      const profile = await serverClient.saveProfile(
        current.session_id,
        variant,
        name,
      );
      toast.success(
        $t(
          current.profile_id
            ? "room_correction.save.updated"
            : "room_correction.save.saved",
          [profile.name],
        ),
      );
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
    if (session.value?.state !== "result" || detached.value) return;
    // an unknown version is a blind comparison, which would lose its answers instead of going on after a reload
    if (session.value.preview === "unknown") return;
    // the answer finds no page to show a failure on
    serverClient.preview(session.value.session_id, null).catch(() => {});
  });

  onBeforeUnmount(() => {
    unmounted = true;
    stopWatching();
    if (session.value && !detached.value) release(session.value);
  });

  return {
    session,
    busy,
    refusal,
    detached,
    run,
    start,
    resume,
    join,
    edit,
    detach,
    cancel,
    discard,
    save,
  };
}

/** Asks before a new session replaces the one the player has. */
export async function confirmReplace(existingId: string, replace: () => void) {
  // without the running session's details the dialog asks with the general text
  const existing = await serverClient.get(existingId).catch(() => null);
  let text = "running.replace_text";
  if (existing?.profile_id) text = "unsaved.replace_text_adjust";
  else if (existing && isUnsavedResult(existing)) text = "unsaved.replace_text";
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.running.replace_title"),
    message: withKeptRecordings($t(`room_correction.${text}`), existing),
    confirmLabel: $t("room_correction.running.replace"),
    onConfirm: replace,
  });
}

function existingSessionId(err: unknown): string | null {
  if (!(err instanceof ApiCommandError)) return null;
  const sessionId = err.data?.session_id;
  return err.data?.code === "session_exists" && typeof sessionId === "string"
    ? sessionId
    : null;
}
