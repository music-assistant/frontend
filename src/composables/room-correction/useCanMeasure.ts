import { ref } from "vue";
import { listCompanionAudioInputs } from "@/plugins/companion";

/** Whether this client records a measurement itself, which only the desktop app does. */
export function useCanMeasure() {
  const canMeasure = ref(false);
  void listCompanionAudioInputs().then(
    (inputs) => (canMeasure.value = inputs !== null),
  );
  return canMeasure;
}
