// Splitting a sparsely loaded queue into what the user picked to play and what
// Autoplay added after it. The server keeps the items the user adds in front of
// the Autoplay items, so those form the tail of the queue.
import type { ItemMapping, QueueItem } from "@/plugins/api/interfaces";

// a divider's value is also its translation key
export type QueueDivider = "now_playing" | "up_next" | "autoplay_next";

/**
 * The divider rendered *before* the item at the given absolute index, if any.
 *
 * "Now playing" labels just the current track; "Up next" introduces what the
 * user picked after it (buffered items included — they keep a subtle
 * "buffered" tint so it's clear they're already cued) and "Next: Autoplay"
 * what Autoplay added after that. A queue that ended has no current track, so
 * it gets neither of the first two.
 *
 * @param index - Absolute index of the item.
 * @param currentIndex - Absolute index of the current item (see `currentQueueIndex`).
 * @param autoplayStart - Absolute index where the Autoplay items start.
 */
export function queueDividerBefore(
  index: number,
  currentIndex: number,
  autoplayStart: number,
): QueueDivider | null {
  if (index === currentIndex) return "now_playing";
  if (index === autoplayStart) return "autoplay_next";
  if (index === currentIndex + 1) return "up_next";
  return null;
}

/**
 * Absolute index of the first upcoming item Autoplay added.
 *
 * An item only counts when the item in front of it is known too (the current
 * item or a loaded one the user picked), so a section never opens halfway an
 * Autoplay run whose start is not loaded yet.
 *
 * @param items - The loaded queue items, keyed by absolute index.
 * @param currentIndex - Absolute index of the current item (see `currentQueueIndex`).
 * @param total - Number of items in the queue.
 * @returns `total` when no such item is loaded.
 */
export function autoplaySectionStart(
  items: ReadonlyMap<number, QueueItem>,
  currentIndex: number,
  total: number,
): number {
  let start = total;
  for (const [index, item] of items) {
    if (index <= currentIndex || index >= start || !item.added_by_autoplay)
      continue;
    const previous = items.get(index - 1);
    if (index - 1 === currentIndex || (previous && !previous.added_by_autoplay))
      start = index;
  }
  return start;
}

/**
 * The distinct containers (album, playlist, ...) the current item and the
 * loaded upcoming items the user picked were played from, in queue order.
 *
 * @param currentItem - The item that is playing, if any.
 * @param items - The loaded queue items, keyed by absolute index.
 * @param currentIndex - Absolute index of the current item (see `currentQueueIndex`).
 * @param autoplayStart - Absolute index where the Autoplay items start.
 */
export function playingFromContainers(
  currentItem: QueueItem | null | undefined,
  items: ReadonlyMap<number, QueueItem>,
  currentIndex: number,
  autoplayStart: number,
): ItemMapping[] {
  const upcoming = [...items]
    .filter(([index]) => index > currentIndex && index < autoplayStart)
    .sort(([a], [b]) => a - b)
    .map(([, item]) => item);
  const containers = new Map<string, ItemMapping>();
  for (const item of [currentItem, ...upcoming]) {
    const container = item?.origin?.container;
    if (container && !containers.has(container.uri))
      containers.set(container.uri, container);
  }
  return [...containers.values()];
}
