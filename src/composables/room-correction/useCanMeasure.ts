import { ref } from "vue";
import { listCompanionAudioInputs } from "@/plugins/companion";

/** Whether this client records a measurement itself, which only the desktop app does. */
export function useCanMeasure() {
  const canMeasure = ref(false);
  void listCompanionAudioInputs().then(
    (inputs) => (canMeasure.value = inputs !== null),
    // the app has the command, and the measurement lets the user look again
    () => (canMeasure.value = true),
  );
  return canMeasure;
}
