import type { RoomCorrectionState } from "@/composables/room-correction/types";
import type { useRoomCorrectionSession } from "@/composables/room-correction/useRoomCorrectionSession";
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
  }: Pick<
    ReturnType<typeof useRoomCorrectionSession>,
    "session" | "detached" | "cancel"
  >,
  {
    stopCapture,
    close,
  }: {
    stopCapture: (sessionId: string) => void;
    close: () => void;
  },
) {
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
    if (kept) askToStop(stop);
    else void stop();
  }

  /** Whether leaving may go ahead now, otherwise asks and calls `leave` once the user agrees. */
  function confirmLeave(leave: () => void): boolean {
    const current = session.value;
    if (!current || detached.value || !LEAVE_ASK_STATES.has(current.state)) {
      return true;
    }
    askToStop(cancelMeasuring, leave);
    return false;
  }

  function askToStop(end: () => Promise<void>, leave?: () => void) {
    eventbus.emit("deleteConfirmationDialog", {
      title: $t("room_correction.leave.title"),
      message: $t("room_correction.leave.text"),
      confirmLabel: $t("room_correction.leave.stop"),
      onConfirm: async () => {
        await end();
        if (!session.value) leave?.();
      },
    });
  }

  return { stopMeasuring, confirmLeave };
}
