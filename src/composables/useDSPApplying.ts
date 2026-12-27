import { onScopeDispose, readonly, ref, watch } from "vue";
import { api } from "@/plugins/api";
import { EventType } from "@/plugins/api/interfaces";

// how long a change shows as applying when the server never tells it is heard
const APPLIED_TIMEOUT_MS = 20_000;

/** Whether a DSP change of a player is not heard yet, from its save until the server tells it is. */
export function useDSPApplying(playerId: () => string | undefined) {
  const applying = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  // counts every change, so a failed save can tell whether a later one is still applying
  let latestChange = 0;

  const endIn = (milliseconds: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => (applying.value = false), milliseconds);
  };
  const markChanged = () => {
    applying.value = true;
    endIn(APPLIED_TIMEOUT_MS);
    return ++latestChange;
  };
  const reset = () => {
    clearTimeout(timer);
    applying.value = false;
  };

  watch(
    playerId,
    (id, _, onCleanup) => {
      reset();
      if (!id) return;
      const unsubscribers = [
        api.subscribe(EventType.PLAYER_DSP_CONFIG_UPDATED, markChanged, id),
        // the data is the seconds until the change is heard
        api.subscribe(
          EventType.PLAYER_DSP_APPLIED,
          (event: { data: number }) => endIn(event.data * 1000),
          id,
        ),
      ];
      onCleanup(() => unsubscribers.forEach((unsubscribe) => unsubscribe()));
    },
    { immediate: true },
  );
  onScopeDispose(reset);

  /** Ends applying after the save of `change` failed, unless a later change came since. */
  const markFailed = (change: number) => {
    if (change === latestChange) reset();
  };

  return { applying: readonly(applying), markChanged, markFailed };
}
