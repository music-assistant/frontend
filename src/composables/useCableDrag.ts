import { onScopeDispose, ref, type Ref } from "vue";

const DRAG_THRESHOLD_PX = 6;
const LONG_PRESS_MS = 550;
const DROP_TARGET_ATTR = "data-drop-target";
const JACK_SELECTOR = "[data-jack]";

export interface CableDrag {
  tag: string;
  fromSearch: boolean;
  // jack of the dragged tag and the pointer, relative to the container
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CableDragHandlers {
  /** Called with the `data-drop-target` value under the pointer, null when off every node. */
  onDrop: (drag: CableDrag, target: string | null) => void;
  onLongPress: (tag: string) => void;
}

/** Pulling a cable from a tag's jack with the pointer, or holding a tag for its unplug dialog. */
export const useCableDrag = function (
  container: Ref<HTMLElement | null>,
  handlers: CableDragHandlers,
) {
  const drag = ref<CableDrag | null>(null);
  let swallowClick = false;
  let longPressTimer: ReturnType<typeof setTimeout> | undefined;
  let stopListening: (() => void) | undefined;

  const relativeTo = (box: DOMRect, x: number, y: number) => ({
    x: x - box.left,
    y: y - box.top,
  });

  const press = function (
    event: PointerEvent,
    tag: string,
    fromSearch: boolean,
  ) {
    const box = container.value?.getBoundingClientRect();
    const row = event.currentTarget as HTMLElement | null;
    if (!box || !row || event.button !== 0) return;
    const jack = (
      row.querySelector(JACK_SELECTOR) ?? row
    ).getBoundingClientRect();
    const origin = relativeTo(
      box,
      jack.left + jack.width / 2,
      jack.top + jack.height / 2,
    );
    const startX = event.clientX;
    const startY = event.clientY;
    stopListening?.();
    // a drag or long press swallows the click that follows it, and no more
    swallowClick = false;

    if (!fromSearch)
      longPressTimer = setTimeout(() => {
        swallowClick = true;
        cleanup();
        handlers.onLongPress(tag);
      }, LONG_PRESS_MS);

    const onMove = (move: PointerEvent) => {
      const moved = Math.hypot(move.clientX - startX, move.clientY - startY);
      if (!drag.value && moved < DRAG_THRESHOLD_PX) return;
      clearTimeout(longPressTimer);
      const pointer = relativeTo(box, move.clientX, move.clientY);
      drag.value = {
        tag,
        fromSearch,
        x1: origin.x,
        y1: origin.y,
        x2: pointer.x,
        y2: pointer.y,
      };
    };
    const onUp = (up: PointerEvent) => {
      const finished = drag.value;
      cleanup();
      if (!finished) return;
      swallowClick = true;
      const target = document
        .elementFromPoint(up.clientX, up.clientY)
        ?.closest(`[${DROP_TARGET_ATTR}]`);
      handlers.onDrop(finished, target?.getAttribute(DROP_TARGET_ATTR) ?? null);
    };
    const cleanup = function () {
      clearTimeout(longPressTimer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", cleanup);
      stopListening = undefined;
      drag.value = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", cleanup);
    stopListening = cleanup;
  };

  /** True once after a drag or long press, so the click that follows it is ignored. */
  const consumeClick = function (): boolean {
    const swallowed = swallowClick;
    swallowClick = false;
    return swallowed;
  };

  onScopeDispose(() => stopListening?.());

  return { drag, press, consumeClick };
};
