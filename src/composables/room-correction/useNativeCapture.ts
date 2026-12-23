import { onBeforeUnmount, ref } from "vue";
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
    recordedId = id;
    error.value = null;
    starting.value = true;
    try {
      await startCompanionCapture(id, deviceId, channel);
      // the app can miss a stop that comes before it records
      if (recordedId !== id) stop(id);
    } catch (err) {
      // stopped by the user while it started
      if (recordedId !== id) return;
      recordedId = null;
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

  // stopping acts only on this session's recording, so it is safe for a session this page did not start
  function stop(id = recordedId ?? sessionId()) {
    if (!id) return;
    if (recordedId === id) recordedId = null;
    void listed
      .then(() => {
        if (!cannotRecord.value) return stopCompanionCapture(id);
      })
      .catch(() => toast.error($t("room_correction.mic.stop_failed")));
  }

  const listed = refresh().then(() => {
    cannotRecord.value = inputs.value === null;
  });
  onBeforeUnmount(() => stop());

  return { inputs, cannotRecord, refresh, starting, error, start, stop };
}
