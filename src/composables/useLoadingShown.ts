import { useTimeoutFn } from "@vueuse/core";
import { readonly, type Ref, ref, watch } from "vue";

// a load quicker than this never shows
const SHOW_DELAY_MS = 150;

/**
 * Whether to show that something loads: from a moment after it started, so a
 * quick load doesn't flash, until it is done.
 */
export function useLoadingShown(isLoading: Readonly<Ref<boolean>>) {
  const shown = ref(false);
  const { start, stop } = useTimeoutFn(
    () => (shown.value = true),
    SHOW_DELAY_MS,
    { immediate: false },
  );
  watch(
    isLoading,
    (loading) => {
      if (loading) return start();
      stop();
      shown.value = false;
    },
    { immediate: true },
  );
  return readonly(shown);
}
