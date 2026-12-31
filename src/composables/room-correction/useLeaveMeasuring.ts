import { computed, ref, watch } from "vue";
import type { RoomCorrectionState } from "@/composables/room-correction/types";
import type { useRoomCorrectionSession } from "@/composables/room-correction/useRoomCorrectionSession";
import { withKeptRecordings } from "@/helpers/room_correction";
import { deviceSuffix, hasRecorded } from "@/helpers/room_correction_measuring";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";

// leaving cancels the session, which loses a measurement still under way
const LEAVE_ASK_STATES: ReadonlySet<RoomCorrectionState> = new Set([
  "waiting_for_mic",
  "level",
  "phone_check",
  "ready",
  "measuring",
  "spot_done",
  "computing",
]);

/**
 * Ends the wizard's session on Stop and on leaving the page, and asks first
 * when that loses something.
 */
export function useLeaveMeasuring(
  {
    session,
    detached,
    cancel,
    discard,
  }: Pick<
    ReturnType<typeof useRoomCorrectionSession>,
    "session" | "detached" | "cancel" | "discard"
  >,
  {
    resultView,
    records,
    stopCapture,
    close,
  }: {
    // the result on screen, with its unsaved changes or while it saves them
    resultView: () =>
      | {
          hasChanges: boolean;
          saving: boolean;
          confirmDrop: (drop: () => void) => void;
        }
      | null
      | undefined;
    // whether this computer records the session
    records: () => boolean;
    stopCapture: (sessionId: string) => void;
    close: () => void;
  },
) {
  // remembered, since a new test volume clears the checks but not their recordings
  const recordedIn = ref<string | null>(null);
  watch(
    session,
    (current, before) => {
      if (current && hasRecorded(current, before)) {
        recordedIn.value = current.session_id;
      }
    },
    { immediate: true },
  );
  // whether recordings stay on the server when the session ends unsaved
  const recordingsStay = computed(
    () =>
      !!session.value?.recordings_kept &&
      session.value.session_id === recordedIn.value,
  );

  // the session is gone once cancelled, so the recording is stopped by the id it had
  async function cancelMeasuring() {
    // the result came while the user was asked, and it stays
    if (session.value?.state === "result") return;
    const id = session.value?.session_id ?? "";
    await cancel();
    if (!session.value) stopCapture(id);
  }

  // a failed cancel keeps the session, and the user with it
  async function stop() {
    await cancelMeasuring();
    if (!session.value) close();
  }

  function stopMeasuring() {
    const kept = session.value?.spots.some(
      (spot) => spot.status === "ok" || spot.status === "analyzing",
    );
    // a session another device runs is not this one's to end without asking
    if (kept || recordingsStay.value || detached.value) askToStop(stop);
    else void stop();
  }

  // a session another device records goes on without this page
  const followed = () => detached.value && !records();

  /** Whether leaving may go ahead now, otherwise asks and calls `leave` once the user agrees. */
  function confirmLeave(leave: () => void): boolean {
    const current = session.value;
    const result = resultView();
    // the page closes on its own once saved, and stays after a failed save
    if (result?.saving) return false;
    if (current && !detached.value && result?.hasChanges) {
      result.confirmDrop(async () => {
        await discard();
        if (!session.value) leave();
      });
      return false;
    }
    if (!current || followed() || !LEAVE_ASK_STATES.has(current.state)) {
      return true;
    }
    askToStop(cancelMeasuring, leave);
    return false;
  }

  function askToStop(end: () => Promise<void>, leave?: () => void) {
    const other = followed();
    eventbus.emit("deleteConfirmationDialog", {
      title: $t(
        `room_correction.${other ? "phone.stop_title" : "leave.title"}`,
      ),
      message: withKeptRecordings(
        $t(
          other
            ? `room_correction.phone.stop_text${deviceSuffix(session.value)}`
            : "room_correction.leave.text",
        ),
        session.value,
      ),
      confirmLabel: $t("room_correction.leave.stop"),
      onConfirm: async () => {
        await end();
        if (!session.value) leave?.();
      },
    });
  }

  return { recordingsStay, stopMeasuring, confirmLeave };
}
