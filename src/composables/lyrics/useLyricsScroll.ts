import { useResizeObserver, useTimeoutFn } from "@vueuse/core";
import { ref, watch, type Ref } from "vue";

const FOLLOW_DELAY_MS = 5000;

export function useLyricsScroll(
  index: Ref<number>,
  anchor: Ref<number>,
  disabled: Ref<boolean>,
) {
  const viewport = ref<HTMLElement>();
  const content = ref<HTMLElement>();
  const browsing = ref(false);
  const focusedLine = ref<number>();
  let following = false;
  const seekTarget = ref<number>();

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
    if (focusedLine.value === undefined) start();
    else stop();
  }

  function onScroll() {
    if (!following && seekTarget.value === undefined) browse();
  }

  function onScrollEnd() {
    following = false;
  }

  function seekTo(target: number) {
    if (target === index.value) {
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
    if (browsing.value) start();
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
    index,
    (current) => {
      if (current === seekTarget.value) resetScroll();
      follow();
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
    seekTarget,
    seekTo,
  };
}
