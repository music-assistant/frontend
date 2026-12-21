import MenuItemIcon from "@/components/MenuItemIcon.vue";
import { getQueueItemMenuItems } from "@/helpers/queue_item_menu_items";
import type { PlayerQueue } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import { h } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playerQueue } from "../fixtures/playerQueue";
import { providerMapping } from "../fixtures/providerMapping";
import { queueItem } from "../fixtures/queueItem";
import { track } from "../fixtures/track";

const { storeMock } = vi.hoisted(() => ({
  storeMock: {
    activePlayerQueue: undefined as PlayerQueue | undefined,
    showFullscreenPlayer: true,
    enabledPlugins: new Set<string>(),
  },
}));

vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => true },
}));

vi.mock("@/plugins/api", () => ({
  default: {
    providers: {
      "test_provider--1": { available: true, supported_features: [] },
    },
    queueCommandPlayIndex: vi.fn(),
    queueCommandMoveNext: vi.fn(),
    queueCommandMoveItemEnd: vi.fn(),
    queueCommandDelete: vi.fn(),
  },
}));

vi.mock("@/plugins/router", () => ({
  default: { push: vi.fn() },
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

const labels = (items: { label: string }[]) => items.map((i) => i.label);

describe("getQueueItemMenuItems", () => {
  beforeEach(() => {
    storeMock.activePlayerQueue = playerQueue({
      items: 5,
      current_index: 0,
      index_in_buffer: 1,
    });
  });

  it("offers the full action set on an up-next item", () => {
    const items = getQueueItemMenuItems(queueItem(), 3);
    expect(labels(items)).toEqual([
      "play_now",
      "play_next",
      "queue_move_end",
      "queue_delete",
    ]);
  });

  it("adds show info for track items", () => {
    const items = getQueueItemMenuItems(queueItem({ media_item: track() }), 3);
    expect(labels(items)).toEqual([
      "play_now",
      "play_next",
      "queue_move_end",
      "queue_delete",
      "show_info",
    ]);
  });

  it("renders queue actions as SVG icons without Vuetify", () => {
    const items = getQueueItemMenuItems(queueItem({ media_item: track() }), 3);
    const wrapper = mount({
      render: () =>
        h(
          "div",
          items.map((item) => h(MenuItemIcon, { icon: item.icon })),
        ),
    });

    expect(wrapper.findAll("svg")).toHaveLength(items.length);
    expect(wrapper.find(".v-icon").exists()).toBe(false);
    wrapper.unmount();
  });

  it("adds the existing share preview action for a supported queue track", () => {
    storeMock.enabledPlugins.add("share_provider");
    const mediaItem = track({ provider_mappings: [providerMapping()] });

    const items = getQueueItemMenuItems(
      queueItem({ media_item: mediaItem }),
      3,
    );

    expect(labels(items)).toContain("share.open_preview");
  });

  it("locks the buffered item while the server locks it", () => {
    storeMock.activePlayerQueue = playerQueue({
      items: 5,
      current_index: 0,
      index_in_buffer: 1,
      last_locked_index: 1,
    });
    const items = getQueueItemMenuItems(queueItem(), 1);
    expect(items.find((i) => i.label === "queue_delete")?.disabled).toBe(true);
  });

  it("frees the buffered item when the server only locks the playing one", () => {
    storeMock.activePlayerQueue = playerQueue({
      items: 5,
      current_index: 0,
      index_in_buffer: 1,
      last_locked_index: 0,
    });
    const items = getQueueItemMenuItems(queueItem(), 1);
    expect(items.find((i) => i.label === "queue_delete")?.disabled).toBe(false);
  });
});
