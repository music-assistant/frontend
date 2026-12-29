// Pointer-driven drag-to-reorder for plain (non-virtualized) vertical lists,
// following the same interaction pattern as the fullscreen player queue
// (useQueueDragReorder): the source row stays in place (consumer dims it), a
// floating "ghost" follows the pointer, and the rows between source and drop
// position slide aside via transforms to reveal where the item will land.
//
// Consumer contract:
// - `listEl` must be `position: relative` (it anchors the ghost and the row
//   position math) and each row must carry `data-drag-index="<index>"`.
// - The drag handle should have `touch-action: none` so touch drags don't
//   scroll the page.
// - A virtualized list passes `rowBox`, since rows scrolled out of view have no
//   element to measure; the rows then need no `data-drag-index`.
import { Ref, computed, onBeforeUnmount, ref } from "vue";

export interface ListRowBox {
  // Y of the row's top within listEl, in px.
  top: number;
  height: number;
}

interface ListDragReorderOptions {
  // Container element holding the rows (rows tagged with data-drag-index).
  listEl: Ref<HTMLElement | null>;
  // Number of rows currently rendered.
  count: () => number;
  // Called on drop with the source index and the final resting index.
  onCommit: (fromIndex: number, toIndex: number) => void;
  onDragStart?: () => void;
  // Layout of the row at an index, for lists that don't render every row.
  rowBox?: (index: number) => ListRowBox | undefined;
  // Whether a drag that ends back where the row started still commits, e.g.
  // because it moves other rows along.
  commitsInPlace?: (source: number) => boolean;
  // Height (px) that pinned headers cover at the top of the scroller, read at
  // drag start; auto-scroll engages below them.
  coveredTop?: () => number;
}

export function useListDragReorder(options: ListDragReorderOptions) {
  const {
    listEl,
    count,
    onCommit,
    onDragStart,
    rowBox,
    commitsInPlace,
    coveredTop,
  } = options;

  // Index of the row being dragged (null when idle) and the index the item
  // would be inserted *before* on drop.
  const dragSourceIndex = ref<number | null>(null);
  const dragDropIndex = ref<number | null>(null);
  // Y of the floating ghost's top, relative to listEl.
  const ghostY = ref(0);
  // Height (px) of the dragged row — the size of the gap the others open up.
  const dragRowHeight = ref(0);
  // Offset between the pointer and the top of the grabbed row, so the ghost
  // keeps the same grip point under the finger instead of jumping.
  let dragGrabOffset = 0;
  // Last pointer Y (viewport px) so the auto-scroll loop can recompute the
  // drop target as the list scrolls under a stationary finger.
  let dragPointerY = 0;
  // Nearest scrollable ancestor, resolved at drag start (null = no scrolling).
  let scrollParent: HTMLElement | null = null;
  let coveredTopHeight = 0;
  // Auto-scroll velocity (px/frame) while the pointer sits near an edge.
  let autoScrollSpeed = 0;
  let autoScrollRaf = 0;
  // Lets cleanup detach every drag listener at once.
  let dragAbort: AbortController | null = null;
  // Where the pointer went down, and whether it has left that spot since; the
  // click that ends a drag which moved is not a click on the row.
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = false;
  // Pointer travel (px) after which a press counts as a drag.
  const CLICK_SLOP = 4;

  const findScrollParent = (el: HTMLElement | null): HTMLElement | null => {
    let node = el?.parentElement ?? null;
    while (node) {
      const overflowY = getComputedStyle(node).overflowY;
      if (
        (overflowY === "auto" || overflowY === "scroll") &&
        node.scrollHeight > node.clientHeight
      ) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  };

  // Y position of a row's top within listEl, ignoring the slide transforms
  // (offsetTop is layout-based, so mid-drag transforms don't feed back into
  // the drop math and cause flicker).
  const rowTopWithinList = (row: HTMLElement): number => {
    const container = listEl.value;
    let y = 0;
    let node: HTMLElement | null = row;
    while (node && node !== container) {
      y += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }
    return y;
  };

  // Layout of every row, read from the rendered rows unless the consumer
  // provides it.
  const measureRows = (): ((index: number) => ListRowBox | undefined) => {
    if (rowBox) return rowBox;
    const rows = new Map<number, ListRowBox>();
    const el = listEl.value;
    if (!el) return () => undefined;
    for (const row of el.querySelectorAll<HTMLElement>("[data-drag-index]")) {
      const index = Number(row.dataset.dragIndex);
      if (Number.isNaN(index)) continue;
      rows.set(index, { top: rowTopWithinList(row), height: row.offsetHeight });
    }
    return (index) => rows.get(index);
  };

  // The pointer must cross a slot boundary by this margin before the drop
  // target flips, so the gap doesn't flap when the pointer rests near one.
  const DROP_HYSTERESIS = 12;

  // Resolve the insertion index (drop *before* this index) for a pointer Y.
  //
  // Rows below the source are evaluated at their *collapsed* positions —
  // where they would sit once the dragged row is lifted out. For tall rows
  // this roughly halves the drag distance per slot: without it the pointer
  // would have to travel past the rest of the source row AND the next row's
  // real midpoint to move a single position down.
  const computeDropIndex = (clientY: number): number => {
    const el = listEl.value;
    const source = dragSourceIndex.value;
    const current = dragDropIndex.value ?? source ?? 0;
    if (!el || source == null) return current;
    const listTop = el.getBoundingClientRect().top;

    const rowAt = measureRows();
    const sourceRow = rowAt(source);
    if (!sourceRow) return current;
    // Full span the source occupies, inter-row gap included (rows below
    // shift up by this much once it is lifted out).
    const nextRow = rowAt(source + 1);
    const sourceSpan = nextRow ? nextRow.top - sourceRow.top : sourceRow.height;

    const scan = (y: number): number => {
      for (let index = 0; index < count(); index++) {
        const row = rowAt(index);
        if (!row) continue;
        const top = index > source ? row.top - sourceSpan : row.top;
        if (y < listTop + top + row.height / 2) return index;
      }
      return count();
    };

    const candidate = scan(clientY);
    if (candidate === current) return current;
    // Only accept the new target when the boundary was crossed by the
    // hysteresis margin (re-scan with the pointer biased back toward the
    // current target).
    const biased = scan(
      candidate > current
        ? clientY - DROP_HYSTERESIS
        : clientY + DROP_HYSTERESIS,
    );
    return biased === candidate ? candidate : current;
  };

  // Set the auto-scroll velocity from how close the pointer is to an edge.
  const updateAutoScroll = (clientY: number) => {
    if (!scrollParent) {
      autoScrollSpeed = 0;
      return;
    }
    const rect = scrollParent.getBoundingClientRect();
    const EDGE = 56; // px from the edge where auto-scroll engages
    const pointerTop = clientY - rect.top;
    // anywhere over a pinned header counts as the edge itself
    const distTop =
      pointerTop - Math.min(coveredTopHeight, Math.max(pointerTop, 0));
    const distBottom = rect.bottom - clientY;
    // a row grabbed near an edge only scrolls once dragged towards it
    if (distTop < EDGE && clientY < dragStartY) {
      autoScrollSpeed = -Math.ceil((EDGE - distTop) / 5);
    } else if (distBottom < EDGE && clientY > dragStartY) {
      autoScrollSpeed = Math.ceil((EDGE - distBottom) / 5);
    } else {
      autoScrollSpeed = 0;
    }
  };

  // Recompute the ghost position and drop target from the current pointer Y.
  const updateDragPositions = (clientY: number) => {
    dragPointerY = clientY;
    const el = listEl.value;
    if (el) {
      ghostY.value = clientY - el.getBoundingClientRect().top - dragGrabOffset;
    }
    dragDropIndex.value = computeDropIndex(clientY);
  };

  function autoScrollFrame() {
    if (dragSourceIndex.value == null) return;
    if (autoScrollSpeed !== 0 && scrollParent) {
      scrollParent.scrollTop += autoScrollSpeed;
      updateDragPositions(dragPointerY);
    }
    autoScrollRaf = requestAnimationFrame(autoScrollFrame);
  }

  const onDragPointerMove = (evt: PointerEvent) => {
    if (dragSourceIndex.value == null) return;
    evt.preventDefault();
    if (
      Math.hypot(evt.clientX - dragStartX, evt.clientY - dragStartY) >
      CLICK_SLOP
    ) {
      dragMoved = true;
    }
    updateAutoScroll(evt.clientY);
    updateDragPositions(evt.clientY);
  };

  const cleanupDrag = () => {
    dragAbort?.abort();
    dragAbort = null;
    if (autoScrollRaf) cancelAnimationFrame(autoScrollRaf);
    autoScrollRaf = 0;
    autoScrollSpeed = 0;
    scrollParent = null;
    dragSourceIndex.value = null;
    dragDropIndex.value = null;
    dragRowHeight.value = 0;
    dragGrabOffset = 0;
  };

  // Swallow the click the browser sends after the pointer is released; it is
  // sent in the same task, so the listener goes again right after.
  const suppressNextClick = () => {
    const swallow = (evt: MouseEvent) => {
      evt.stopPropagation();
      evt.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() =>
      window.removeEventListener("click", swallow, { capture: true }),
    );
  };

  const finishDrag = (commit: boolean) => {
    const source = dragSourceIndex.value;
    const drop = dragDropIndex.value;
    const moved = dragMoved;
    if (moved) suppressNextClick();
    cleanupDrag();
    // a press that barely moved is a click, even when it crossed a row edge
    if (!commit || !moved || source == null || drop == null) return;
    // Removing the source first shifts everything after it down by one, so the
    // final resting index is one lower when dropping below the original spot.
    const finalIndex = drop > source ? drop - 1 : drop;
    if (finalIndex === source && !commitsInPlace?.(source)) return;
    onCommit(source, finalIndex);
  };

  // Begin dragging a row from its drag handle.
  const startItemDrag = (evt: PointerEvent, index: number) => {
    // Primary mouse button / touch / pen only.
    if (evt.pointerType === "mouse" && evt.button !== 0) return;
    const el = listEl.value;
    if (!el || index < 0 || index >= count()) return;

    const row = measureRows()(index);
    if (!row) return;

    const listTop = el.getBoundingClientRect().top;
    const rowTop = row.top;
    dragRowHeight.value = row.height;
    dragGrabOffset = evt.clientY - listTop - rowTop;
    ghostY.value = rowTop;

    dragSourceIndex.value = index;
    dragDropIndex.value = index;
    dragPointerY = evt.clientY;
    dragStartX = evt.clientX;
    dragStartY = evt.clientY;
    dragMoved = false;
    scrollParent = findScrollParent(el);
    coveredTopHeight = coveredTop?.() ?? 0;
    autoScrollSpeed = 0;
    onDragStart?.();
    dragAbort = new AbortController();
    const { signal } = dragAbort;
    window.addEventListener("pointermove", onDragPointerMove, {
      passive: false,
      signal,
    });
    window.addEventListener("pointerup", () => finishDrag(true), { signal });
    window.addEventListener("pointercancel", () => finishDrag(false), {
      signal,
    });
    autoScrollRaf = requestAnimationFrame(autoScrollFrame);
  };

  // Index of the row currently being dragged (the dimmed source row).
  const draggingIndex = computed(() => dragSourceIndex.value);

  // Whether a reorder drag is in progress (drives the ghost + gap rendering).
  const isDragging = computed(() => dragSourceIndex.value !== null);

  // Index the dragged row would be inserted *before* on drop (null when idle),
  // for consumers that draw the landing slot themselves.
  const dropIndex = computed(() => dragDropIndex.value);

  // Extra Y offset for a row so the rows between the source and the drop
  // target slide aside, opening a gap the size of the dragged row exactly
  // where it will land. Returns 0 for everything else (incl. the source row).
  const rowOffset = (index: number): number => {
    const source = dragSourceIndex.value;
    const drop = dragDropIndex.value;
    if (source == null || drop == null || index === source) return 0;
    const height = dragRowHeight.value;
    // Dragging down: rows below the source and above the target shift up.
    if (drop > source && index > source && index < drop) return -height;
    // Dragging up: rows from the target down to the source shift down.
    if (drop < source && index >= drop && index < source) return height;
    return 0;
  };

  onBeforeUnmount(cleanupDrag);

  return {
    startItemDrag,
    draggingIndex,
    isDragging,
    dropIndex,
    ghostY,
    dragRowHeight,
    rowOffset,
  };
}
