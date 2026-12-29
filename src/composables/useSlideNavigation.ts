import { useSwipe } from "@vueuse/core";
import { computed, ref, toValue, type MaybeRefOrGetter, type Ref } from "vue";

const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
const SWIPE_STEPS: Record<string, number> = { left: 1, right: -1 };

/**
 * Moves through a row of slides with buttons, the arrow keys and swipes on
 * `swipeTarget`, stopping at the first and the last slide.
 *
 * Bind `onKeydown` to the element that holds the focus while the slides show.
 */
export function useSlideNavigation(
  count: MaybeRefOrGetter<number>,
  swipeTarget: Readonly<Ref<HTMLElement | null | undefined>>,
) {
  const index = ref(0);
  const isFirst = computed(() => index.value === 0);
  const isLast = computed(() => index.value >= toValue(count) - 1);

  const goTo = function (target: number): void {
    index.value = Math.max(0, Math.min(target, toValue(count) - 1));
  };
  const next = () => goTo(index.value + 1);
  const previous = () => goTo(index.value - 1);

  const onKeydown = function (event: KeyboardEvent): void {
    const step = KEY_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    goTo(index.value + step);
  };

  useSwipe(swipeTarget, {
    onSwipeEnd: (_event, direction) => {
      const step = SWIPE_STEPS[direction];
      if (step) goTo(index.value + step);
    },
  });

  return { index, isFirst, isLast, goTo, next, previous, onKeydown };
}
