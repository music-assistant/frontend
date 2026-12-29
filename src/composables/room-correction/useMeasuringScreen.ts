import { computed, ref, watch, type Ref } from "vue";
import { until } from "@vueuse/core";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import type { useNativeCapture } from "@/composables/room-correction/useNativeCapture";
import { measuringScreen } from "@/helpers/room_correction_measuring";

/**
 * The measuring screen a session is on, with the ways the user can leave its
 * usual order: back to the test volume, and to another microphone.
 */
export function useMeasuringScreen({
  session,
  hasResult,
  stopLevel,
  capture,
}: {
  session: Ref<RoomCorrectionSession | null>;
  hasResult: () => boolean;
  stopLevel: () => Promise<boolean>;
  capture: Pick<ReturnType<typeof useNativeCapture>, "error" | "stop">;
}) {
  // the user went back from a refused spot to change the test volume
  const settingVolume = ref(false);
  // the user returned to the refused spot, which a new volume sends through the microphone check first
  const backAtSpot = ref(false);
  // a microphone this device stopped on purpose is not lost
  const switchingMic = ref(false);

  const screen = computed(() =>
    session.value && !hasResult()
      ? measuringScreen(session.value, settingVolume.value, backAtSpot.value)
      : null,
  );
  const idle = computed(
    () =>
      session.value?.state === "ready" || session.value?.state === "spot_done",
  );

  async function backToSpot() {
    if (!idle.value) {
      // the noise may have ended on its own meanwhile
      if (!(await stopLevel()) && !idle.value) return;
      // the server answers before the noise ends
      await until(() => session.value?.state).not.toBe("level");
      if (!idle.value) return;
    }
    settingVolume.value = false;
    backAtSpot.value = true;
  }

  function useAnotherMic() {
    switchingMic.value = true;
    capture.stop();
  }

  watch(
    () => session.value?.state,
    (state) => {
      if (state === "level" || idle.value) return;
      settingVolume.value = false;
      backAtSpot.value = false;
    },
  );
  watch(
    () => session.value?.capture?.connected,
    (connected) => {
      if (!connected) return;
      capture.error.value = null;
      if (!session.value?.error) switchingMic.value = false;
    },
  );
  watch(
    () => session.value?.error,
    (error) => {
      if (!error) switchingMic.value = false;
    },
  );

  return { screen, settingVolume, switchingMic, backToSpot, useAnotherMic };
}
