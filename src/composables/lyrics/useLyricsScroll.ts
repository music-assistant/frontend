import { useResizeObserver, useTimeoutFn } from "@vueuse/core";
import { ref, watch, type Ref } from "vue";

const FOLLOW_DELAY_MS = 5000;
const SEEK_TOLERANCE_SECONDS = 1;

export function useLyricsScroll(
  index: Ref<number>,
  anchor: Ref<number>,
  disabled: Ref<boolean>,
  position: Ref<number | undefined>,
) {
  const viewport = ref<HTMLElement>();
  const content = ref<HTMLElement>();
  const browsing = ref(false);
  const focusedLine = ref<number>();
  let following = false;
  let touching = false;
  const seekTarget = ref<number>();
  let requestedPosition: number;

  function follow(behavior: ScrollBehavior = "smooth") {
    if (seekTarget.value !== undefined) return;
    const container = viewport.value;
    const line = content.value?.children[Math.max(index.value, 0)];
    if (!container || !line || browsing.value || disabled.value) return;
    const rect = line.getBoundingClientRect();
    const center =
      rect.top - container.getBoundingClientRect().top + rect.height / 2;
    const distance = center - container.clientHeight * anchor.value;
    if (Math.abs(distance) < 1) return;
    following = true;
    container.scrollTo({ top: container.scrollTop + distance, behavior });
  }

  function resumeFollowing() {
    resetScroll();
    follow();
  }

  const { start, stop } = useTimeoutFn(resumeFollowing, FOLLOW_DELAY_MS, {
    immediate: false,
  });

  function browse() {
    following = false;
    seekTarget.value = undefined;
    browsing.value = true;
    scheduleFollow();
  }

  function scheduleFollow() {
    if (touching || focusedLine.value !== undefined) stop();
    else start();
  }

  function onTouchStart() {
    touching = true;
    if (browsing.value) scheduleFollow();
  }

  function onTouchEnd(event: TouchEvent) {
    const lyrics = event.currentTarget as Node;
    touching = Array.from(event.touches).some((touch) =>
      lyrics.contains(touch.target as Node),
    );
    if (browsing.value) scheduleFollow();
  }

  function onScroll() {
    if (!following && seekTarget.value === undefined) browse();
  }

  function onScrollEnd() {
    following = false;
  }

  function seekTo(target: number, seconds: number) {
    requestedPosition = seconds;
    if (position.value === seconds) {
      resumeFollowing();
    } else {
      // Keep the selected line visible until the player reports the seek.
      seekTarget.value = target;
      start();
    }
  }

  function resetScroll() {
    stop();
    seekTarget.value = undefined;
    browsing.value = false;
  }

  function onLineFocus(event: FocusEvent, line: number) {
    if (!(event.target as HTMLElement).matches(":focus-visible")) return;
    focusedLine.value = line;
    browse();
  }

  function onLineBlur() {
    if (focusedLine.value === undefined) return;
    focusedLine.value = undefined;
    if (browsing.value) scheduleFollow();
  }

  function onKeydown(event: KeyboardEvent) {
    if (
      event.target instanceof HTMLButtonElement &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      event.preventDefault();
      event.stopPropagation();
      const buttons = content.value?.querySelectorAll("button");
      if (!buttons) return;
      const current = Array.from(buttons).indexOf(event.target);
      const next = buttons[current + (event.key === "ArrowDown" ? 1 : -1)];
      next?.focus({ preventScroll: true });
      next?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (
      ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(
        event.key,
      )
    )
      browse();
  }

  watch(
    [index, position],
    ([current, seconds], [previous, previousSeconds]) => {
      if (seekTarget.value === undefined) {
        if (current !== previous) follow();
        return;
      }
      // A delayed report can land on the next line or leave the index unchanged.
      if (
        seconds !== undefined &&
        seconds !== previousSeconds &&
        seconds >= requestedPosition &&
        seconds <= requestedPosition + SEEK_TOLERANCE_SECONDS
      )
        resumeFollowing();
    },
    { flush: "post" },
  );
  useResizeObserver([viewport, content], () => follow("instant"));

  return {
    viewport,
    content,
    browsing,
    browse,
    resumeFollowing,
    resetScroll,
    onKeydown,
    onLineFocus,
    onLineBlur,
    focusedLine,
    onScroll,
    onScrollEnd,
    onTouchStart,
    onTouchEnd,
    seekTarget,
    seekTo,
  };
}
