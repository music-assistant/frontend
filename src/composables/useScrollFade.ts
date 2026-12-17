import {
  useResizeObserver,
  useScroll,
  type MaybeComputedElementRef,
} from "@vueuse/core";
import { computed, toValue, type ComputedRef } from "vue";

const FADES = {
  x: {
    end: "[mask-image:linear-gradient(to_right,black_calc(100%-1.5rem),transparent)]",
    start:
      "[mask-image:linear-gradient(to_left,black_calc(100%-1.5rem),transparent)]",
    both: "[mask-image:linear-gradient(to_right,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)]",
  },
  y: {
    end: "[mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]",
    start:
      "[mask-image:linear-gradient(to_top,black_calc(100%-1.5rem),transparent)]",
    both: "[mask-image:linear-gradient(to_bottom,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)]",
  },
};

// px; focus scrolls an item into view but not the padding of the row beside
// it, which still counts as the edge
const EDGE_OFFSET = 4;

/**
 * The class for a row that scrolls sideways, or a list that scrolls down with
 * `axis` "y", fading it out at each edge with more of it past that edge, so it
 * reads as one to scroll rather than one that is cut off. Empty while
 * everything fits. Measured again as it or what is in it changes size.
 */
export function useScrollFade(
  scroller: MaybeComputedElementRef<HTMLElement | null | undefined>,
  axis: "x" | "y" = "x",
): ComputedRef<string> {
  const vertical = axis === "y";
  const { arrivedState, measure } = useScroll(scroller, {
    offset: vertical
      ? { top: EDGE_OFFSET, bottom: EDGE_OFFSET }
      : { left: EDGE_OFFSET, right: EDGE_OFFSET },
    observe: true,
  });
  // an item can change width without the row doing so, and by its padding alone
  useResizeObserver(
    () => {
      const row = toValue(scroller);
      return row ? [row, ...(Array.from(row.children) as HTMLElement[])] : [];
    },
    measure,
    { box: "border-box" },
  );

  return computed(() => {
    const fade = FADES[axis];
    const atStart = vertical ? arrivedState.top : arrivedState.left;
    const atEnd = vertical ? arrivedState.bottom : arrivedState.right;
    if (atStart && atEnd) return "";
    if (atStart) return fade.end;
    if (atEnd) return fade.start;
    return fade.both;
  });
}
