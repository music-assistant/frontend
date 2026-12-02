import {
  useResizeObserver,
  useScroll,
  type MaybeComputedElementRef,
} from "@vueuse/core";
import { computed, type ComputedRef } from "vue";

const FADE_END =
  "[mask-image:linear-gradient(to_right,black_calc(100%-1.5rem),transparent)]";
const FADE_START =
  "[mask-image:linear-gradient(to_left,black_calc(100%-1.5rem),transparent)]";
const FADE_BOTH =
  "[mask-image:linear-gradient(to_right,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)]";

/**
 * The class for a row that scrolls sideways, fading it out at each edge with
 * more of the row past it, so it reads as a row to scroll rather than one that
 * is cut off. Empty while everything fits.
 */
export function useScrollFade(
  scroller: MaybeComputedElementRef<HTMLElement | null | undefined>,
): ComputedRef<string> {
  const { arrivedState, measure } = useScroll(scroller);
  useResizeObserver(scroller, measure);

  return computed(() => {
    if (arrivedState.left && arrivedState.right) return "";
    if (arrivedState.left) return FADE_END;
    if (arrivedState.right) return FADE_START;
    return FADE_BOTH;
  });
}
