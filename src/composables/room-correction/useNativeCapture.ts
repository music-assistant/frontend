import { computed, onBeforeUnmount, ref } from "vue";
import { toast } from "vue-sonner";
import {
  listCompanionAudioInputs,
  startCompanionCapture,
  stopCompanionCapture,
  type AudioInput,
} from "@/plugins/companion";
import { $t } from "@/plugins/i18n";

// the texts for the codes the desktop app refuses a recording with
const REFUSAL_TEXTS = new Map([
  // an input set above the rate the server records
  ["sample_rate_too_high", "room_correction.mic.rate_too_high"],
  // a microphone the system does not allow
  ["microphone_permission_denied", "room_correction.mic.permission_denied"],
]);

// kept through a reload of this window, during which the desktop app records on
const RECORDED_STORAGE_KEY = "room_correction_recorded_session";

/** Recording a session through an input of the computer, which only the desktop app can. */
export function useNativeCapture(sessionId: () => string) {
  // null when this client cannot record
  const inputs = ref<AudioInput[] | null>(null);
  // known once the inputs were asked for, and kept, since a later look at them can fail
  const cannotRecord = ref(false);
  const starting = ref(false);
  const error = ref<string | null>(null);
  // the session this page has the app record, which outlasts the page's view of the session
  let recordedId: string | null = null;
  // the one this window has it record, also since before a reload
  const windowRecordedId = ref(sessionStorage.getItem(RECORDED_STORAGE_KEY));
  const recordsSession = computed(
    () => !!sessionId() && windowRecordedId.value === sessionId(),
  );

  function remember(id: string | null) {
    recordedId = id;
    windowRecordedId.value = id;
    if (id) sessionStorage.setItem(RECORDED_STORAGE_KEY, id);
    else sessionStorage.removeItem(RECORDED_STORAGE_KEY);
  }

  async function refresh() {
    try {
      inputs.value = await listCompanionAudioInputs();
    } catch {
      // the last list stays, and an empty one offers to look again
      inputs.value ??= [];
      toast.error($t("room_correction.mic.list_failed"));
    }
  }

  async function start(deviceId: string, channel: number) {
    const id = sessionId();
    remember(id);
    error.value = null;
    starting.value = true;
    try {
      await startCompanionCapture(id, deviceId, channel);
      // the app can miss a stop that comes before it records
      if (recordedId !== id) stop(id);
    } catch (err) {
      // stopped by the user while it started
      if (recordedId !== id) return;
      remember(null);
      const reason =
        typeof err === "string" ? err : err instanceof Error ? err.message : "";
      const refusal = REFUSAL_TEXTS.get(reason);
      error.value = [
        $t("room_correction.mic.computer_failed"),
        refusal ? $t(refusal) : reason,
      ]
        .filter(Boolean)
        .join(" ");
    } finally {
      starting.value = false;
    }
  }

  // a recording of another session goes on, and so does another device's
  function stop(id = recordedId ?? (recordsSession.value ? sessionId() : "")) {
    if (!id) return;
    if (windowRecordedId.value === id) remember(null);
    void listed
      .then(() => {
        if (!cannotRecord.value) return stopCompanionCapture(id);
      })
      .catch(() => {
        toast.error($t("room_correction.mic.stop_failed"));
        // it still records the open session, so the user can stop it again
        if (sessionId() === id && !windowRecordedId.value) remember(id);
      });
  }

  const listed = refresh().then(() => {
    cannotRecord.value = inputs.value === null;
  });
  onBeforeUnmount(() => stop());

  return {
    inputs,
    cannotRecord,
    recordsSession,
    refresh,
    starting,
    error,
    start,
    stop,
  };
}
