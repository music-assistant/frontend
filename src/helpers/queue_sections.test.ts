import { MediaType, type QueueItem } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { itemMapping } from "../../tests/fixtures/itemMapping";
import { queueItem } from "../../tests/fixtures/queueItem";
import {
  autoplaySectionStart,
  playingFromContainers,
  queueDividerBefore,
} from "./queue_sections";

const picked = (index: number, overrides: Partial<QueueItem> = {}) =>
  queueItem({
    queue_item_id: `item-${index}`,
    added_by_autoplay: false,
    ...overrides,
  });
const autoplay = (index: number) =>
  queueItem({ queue_item_id: `item-${index}`, added_by_autoplay: true });

/** A loaded window of items, keyed by absolute index from `first` on. */
const loaded = (first: number, items: QueueItem[]) =>
  new Map(items.map((item, offset) => [first + offset, item]));

const fromContainer = (index: number, itemId: string) =>
  picked(index, {
    origin: {
      container: itemMapping({ item_id: itemId, name: `Album ${itemId}` }),
      provider_instance: null,
      item_id: null,
    },
  });

describe("queueDividerBefore", () => {
  // the current item at 2, two picked items, then Autoplay from 5 on
  const dividers = (autoplayStart: number) =>
    [0, 1, 2, 3, 4, 5, 6].map((index) =>
      queueDividerBefore(index, 2, autoplayStart),
    );

  it("introduces the picked items and then the Autoplay items", () => {
    expect(dividers(5)).toEqual([
      null,
      null,
      "now_playing",
      "up_next",
      null,
      "autoplay_next",
      null,
    ]);
  });

  it("goes straight to Autoplay when nothing picked is up next", () => {
    expect(dividers(3)).toEqual([
      null,
      null,
      "now_playing",
      "autoplay_next",
      null,
      null,
      null,
    ]);
  });

  it("has no Autoplay divider for a queue without Autoplay items", () => {
    expect(dividers(7)).not.toContain("autoplay_next");
  });

  it("introduces every item as up next in a queue that never started", () => {
    expect(queueDividerBefore(0, -1, 3)).toBe("up_next");
  });
});

describe("autoplaySectionStart", () => {
  it("has no section for a queue without Autoplay items", () => {
    const items = loaded(0, [picked(0), picked(1), picked(2)]);

    expect(autoplaySectionStart(items, 0, 3)).toBe(3);
  });

  it("opens the section at the first Autoplay item after the picked ones", () => {
    const items = loaded(0, [
      picked(0),
      picked(1),
      picked(2),
      autoplay(3),
      autoplay(4),
    ]);

    expect(autoplaySectionStart(items, 0, 5)).toBe(3);
  });

  it("opens the section right after an Autoplay item that is playing", () => {
    const items = loaded(0, [picked(0), autoplay(1), autoplay(2), autoplay(3)]);

    expect(autoplaySectionStart(items, 1, 4)).toBe(2);
  });

  it("opens the section right after the current item when that is not loaded", () => {
    const items = loaded(51, [autoplay(51), autoplay(52)]);

    expect(autoplaySectionStart(items, 50, 53)).toBe(51);
  });

  it("leaves Autoplay items that already played out of the section", () => {
    const items = loaded(0, [autoplay(0), picked(1), picked(2), autoplay(3)]);

    expect(autoplaySectionStart(items, 1, 4)).toBe(3);
  });

  it("does not open the section halfway a run whose start is not loaded", () => {
    // items 2..49 are not loaded, so where the run starts is unknown
    const items = loaded(0, [picked(0), picked(1)]);
    for (const [index, item] of loaded(50, [autoplay(50), autoplay(51)])) {
      items.set(index, item);
    }

    expect(autoplaySectionStart(items, 0, 52)).toBe(52);
  });

  it("opens the section at the first Autoplay item when a picked item follows it", () => {
    const items = loaded(0, [picked(0), autoplay(1), picked(2), autoplay(3)]);

    expect(autoplaySectionStart(items, 0, 4)).toBe(1);
  });

  it("has no section for an ended queue", () => {
    const items = loaded(0, [picked(0), autoplay(1)]);

    expect(autoplaySectionStart(items, 2, 2)).toBe(2);
  });

  it("has no section for items of a server that does not mark them", () => {
    const items = loaded(0, [queueItem(), queueItem(), queueItem()]);

    expect(autoplaySectionStart(items, 0, 3)).toBe(3);
  });
});

describe("playingFromContainers", () => {
  it("lists each container once, starting with the playing item's", () => {
    const current = fromContainer(0, "b");
    const items = loaded(0, [
      current,
      fromContainer(1, "a"),
      fromContainer(2, "b"),
      fromContainer(3, "a"),
    ]);

    const containers = playingFromContainers(current, items, 0, 4);

    expect(containers.map((container) => container.item_id)).toEqual([
      "b",
      "a",
    ]);
  });

  it("leaves out the containers of played and Autoplay items", () => {
    const current = fromContainer(1, "playing");
    const items = loaded(0, [
      fromContainer(0, "played"),
      current,
      fromContainer(2, "picked"),
      fromContainer(3, "autoplay"),
    ]);

    const containers = playingFromContainers(current, items, 1, 3);

    expect(containers.map((container) => container.item_id)).toEqual([
      "playing",
      "picked",
    ]);
  });

  it("takes the playing item's container when that item is not loaded", () => {
    const current = fromContainer(80, "playing");
    const items = loaded(0, [fromContainer(0, "played")]);

    expect(playingFromContainers(current, items, 80, 81)).toEqual([
      current.origin?.container,
    ]);
  });

  it("skips items that were not played from a container", () => {
    const items = loaded(0, [
      picked(0),
      fromContainer(1, "a"),
      picked(2, {
        origin: { container: null, provider_instance: null, item_id: null },
      }),
    ]);

    const containers = playingFromContainers(null, items, -1, 3);

    expect(containers).toHaveLength(1);
    expect(containers[0].media_type).toBe(MediaType.ALBUM);
  });
});
