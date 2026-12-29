import { readonly, ref, watch } from "vue";
import { useEventListener } from "@vueuse/core";
import { toast } from "vue-sonner";
import {
  commandErrorCode,
  commandErrorMessage,
  ENDED_STATES,
  errorMessage,
  unlessGone,
} from "@/helpers/room_correction";
import { api, ConnectionState } from "@/plugins/api";
import { serverClient } from "./serverClient";
import type { RoomCorrectionSession, RoomCorrectionVariant } from "./types";

interface MinimizedSession {
  sessionId: string;
  playerId: string;
  // another device runs the session, so leaving its page ends nothing
  joined: boolean;
  // the saved correction an adjust session changes, opened again when the session is gone
  profileId: string | null;
  preview: RoomCorrectionVariant | null;
  // the choice tapped last, until the server answered it
  picked: RoomCorrectionVariant | null;
  // a switch of the preview is not heard yet
  switching: boolean;
  // the user closed the bar, which stays until the preview ended
  closing: boolean;
  // the version the session has selected
  selected: RoomCorrectionVariant | null;
  // the version On plays, also one the user picked while Off played, which the session does not know yet
  variant: RoomCorrectionVariant | null;
}

const minimized = ref<MinimizedSession | null>(null);
let stopFollowing: (() => void) | undefined;
// counts the session's events, since a read's answer can be older than one
let events = 0;
// counts the taps, since only the answer to the last one settles what plays
let picks = 0;

function clear() {
  stopFollowing?.();
  stopFollowing = undefined;
  minimized.value = null;
}

function show(updated: RoomCorrectionSession) {
  if (ENDED_STATES.has(updated.state)) {
    // the server closes an adjust session nobody used for a while, which the bar would just drop
    if (updated.error === "idle_closed") {
      toast.info(errorMessage(updated.error, updated));
    }
    clear();
  } else if (minimized.value) {
    minimized.value.preview = updated.preview;
    minimized.value.switching = updated.preview_switching;
    const selected = updated.result?.selected ?? null;
    const { variant } = minimized.value;
    // a new design can rule out the version picked while Off played
    const ruledOut = variant && updated.result?.variants[variant]?.not_allowed;
    if (selected !== minimized.value.selected || ruledOut) {
      minimized.value.variant = selected;
    }
    minimized.value.selected = selected;
  }
}

// events sent while the connection was down are lost
async function refresh(connected: boolean) {
  const current = minimized.value;
  if (!connected || !current) return;
  const seen = events;
  let fresh: RoomCorrectionSession | null = null;
  try {
    fresh = await serverClient.get(current.sessionId);
  } catch (err) {
    if (commandErrorCode(err) !== "unknown_session") {
      toast.error(commandErrorMessage(err));
      return;
    }
  }
  if (minimized.value?.sessionId !== current.sessionId) return;
  if (!fresh) clear();
  else if (events === seen) show(fresh);
}

/** The room correction comparison the user collapsed into a bar, while it keeps playing. */
export const minimizedSession = readonly(minimized);

// the bar holds one comparison, so the one it held stops as if its page was left
async function endPreview(sessionId: string): Promise<boolean> {
  try {
    await unlessGone(serverClient.preview(sessionId, null));
    return true;
  } catch (err) {
    toast.error(commandErrorMessage(err));
    return false;
  }
}

/** Collapses a session's comparison into the bar until it ends or is opened again. */
export function minimizeSession(
  session: RoomCorrectionSession,
  variant: RoomCorrectionVariant | null = session.result?.selected ?? null,
  joined = false,
) {
  const replaced = minimized.value;
  if (
    replaced &&
    !replaced.joined &&
    replaced.sessionId !== session.session_id
  ) {
    void endPreview(replaced.sessionId);
  }
  clear();
  minimized.value = {
    sessionId: session.session_id,
    playerId: session.player_id,
    joined,
    profileId: session.profile_id,
    preview: session.preview,
    picked: null,
    switching: session.preview_switching,
    closing: false,
    selected: session.result?.selected ?? null,
    variant,
  };
  const unsubscribe = serverClient.subscribe(session.session_id, (updated) => {
    events++;
    show(updated);
  });
  const stopRefreshing = watch(
    () => api.state.value === ConnectionState.INITIALIZED,
    refresh,
  );
  // the bar goes with the tab, so nothing could end its preview later
  const stopEnding = useEventListener(window, "pagehide", () => {
    // an unknown version is a blind comparison, which goes on after a reload
    if (joined || minimized.value?.preview === "unknown") return;
    // the answer finds no page to show a failure on
    serverClient.preview(session.session_id, null).catch(() => {});
  });
  stopFollowing = () => {
    unsubscribe();
    stopEnding();
    stopRefreshing();
  };
}

/** Switches the collapsed comparison to Off or to the version On plays. */
export async function setMinimizedCorrection(on: boolean) {
  const current = minimized.value;
  if (!current?.variant) return;
  const preview = on ? current.variant : "off";
  // a tap on the choice that plays would only switch playback to it again
  if ((current.picked ?? current.preview) === preview) return;
  const pick = ++picks;
  current.picked = preview;
  current.switching = true;
  try {
    await serverClient.preview(current.sessionId, preview);
  } catch (err) {
    if (pick === picks) current.switching = false;
    toast.error(commandErrorMessage(err, current.playerId));
  } finally {
    if (pick === picks) current.picked = null;
  }
}

/** Ends the collapsed comparison and its bar, leaving the result unsaved on the server. */
export async function closeMinimizedSession() {
  const current = minimized.value;
  if (!current || current.closing) return;
  if (current.joined) return clear();
  current.closing = true;
  const ended = await endPreview(current.sessionId);
  // while the preview plays on, the bar stays to try again
  if (!ended) current.closing = false;
  // the user may have opened the result again meanwhile
  else if (minimized.value === current) clear();
}

/** Takes the bar away if the server no longer knows its session. */
export async function dropGoneSession() {
  const current = minimized.value;
  if (!current) return;
  try {
    await serverClient.get(current.sessionId);
  } catch (err) {
    // any other failure leaves the bar, which reads the session again on a reconnect
    if (
      commandErrorCode(err) === "unknown_session" &&
      minimized.value === current
    ) {
      clear();
    }
  }
}

/** Takes the session out of the bar to open it again, returning it. */
export function restoreSession(): MinimizedSession | null {
  const restored = minimized.value;
  clear();
  return restored;
}
