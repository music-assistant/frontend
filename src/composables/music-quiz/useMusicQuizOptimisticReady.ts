import { computed, ref, toValue, watch, type MaybeRefOrGetter } from "vue";

export interface MusicQuizOptimisticReadyOptions {
  ready: MaybeRefOrGetter<boolean>;
  busy: MaybeRefOrGetter<boolean>;
  roundIndex: MaybeRefOrGetter<number>;
  onReady: () => void;
}

/**
 * A player's Ready state that flips as soon as they tap, before the server
 * confirms it. It falls back if the request fails and resets every round.
 */
export function useMusicQuizOptimisticReady(
  options: MusicQuizOptimisticReadyOptions,
) {
  const readyRequested = ref(false);
  const isReady = computed(
    () => toValue(options.ready) || readyRequested.value,
  );

  watch(
    () => toValue(options.roundIndex),
    () => {
      readyRequested.value = false;
    },
  );
  watch(
    () => toValue(options.busy),
    (busy, wasBusy) => {
      if (wasBusy && !busy && !toValue(options.ready)) {
        readyRequested.value = false;
      }
    },
  );

  function markReady() {
    if (toValue(options.busy) || isReady.value) return;
    readyRequested.value = true;
    options.onReady();
  }

  return { isReady, markReady };
}
