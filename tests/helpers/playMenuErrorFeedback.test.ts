/**
 * A play menu entry whose request fails must show an error toast. The menu has
 * closed by then, so without one the user cannot tell that nothing was started.
 */
import type { MusicAssistantApi } from "@/plugins/api";
import type { PlayerQueue } from "@/plugins/api/interfaces";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { mockApi, mockStore, mockEventbusEmit, mockToastError } = vi.hoisted(
  () => ({
    mockApi: {
      playMedia: vi.fn<MusicAssistantApi["playMedia"]>(),
      queueCommandPlayIndex:
        vi.fn<MusicAssistantApi["queueCommandPlayIndex"]>(),
      providerManifests: {},
      providers: {},
      players: {},
    },
    mockStore: {
      activePlayer: { available: true, player_id: "test_player" },
      activePlayerQueue: undefined as PlayerQueue | undefined,
      enabledPlugins: new Set<string>(),
    },
    mockEventbusEmit: vi.fn(),
    mockToastError: vi.fn(),
  }),
);

vi.mock("@/plugins/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/plugins/api")>()),
  default: mockApi,
  api: mockApi,
}));

vi.mock("@/plugins/store", () => ({
  store: mockStore,
}));

// signed in as a member
vi.mock("@/plugins/auth", async () => {
  const { BUILTIN_ROLE_SCOPES, scopeChecker } =
    await import("../fixtures/scopes");
  return {
    authManager: { hasScope: vi.fn(scopeChecker(BUILTIN_ROLE_SCOPES.user)) },
  };
});

vi.mock("@/plugins/eventbus", () => ({
  eventbus: {
    on: vi.fn(),
    off: vi.fn(),
    emit: mockEventbusEmit,
  },
}));

vi.mock("@/plugins/router", () => ({
  default: { push: vi.fn() },
}));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: { player_id: null },
  WebPlayerMode: {},
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("@/helpers/icon", () => ({
  getLucideIcon: () => undefined,
  PLAYER_ICON_FALLBACK: "speaker",
}));

vi.mock("vue-sonner", () => ({
  toast: { error: mockToastError },
}));

import { getQueueItemMenuItems } from "@/helpers/queue_item_menu_items";
import { showPlayMenuForMediaItem } from "@/layouts/default/ItemContextMenu.vue";
import { ConnectionLostError } from "@/plugins/api";
import { album } from "../fixtures/album";
import { playerQueue } from "../fixtures/playerQueue";
import { podcast } from "../fixtures/podcast";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { queueItem } from "../fixtures/queueItem";

beforeEach(() => {
  mockApi.playMedia.mockReset();
  mockApi.playMedia.mockRejectedValue(new ConnectionLostError());
  mockApi.queueCommandPlayIndex.mockRejectedValue(new ConnectionLostError());
  mockEventbusEmit.mockReset();
  mockToastError.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

it.each([
  { label: "play_now", item: album() },
  { label: "play_shuffled", item: album() },
  {
    label: "play_from_here_to_latest",
    item: podcastEpisode(),
    parentItem: podcast(),
  },
])(
  "shows a toast when $label fails on a lost connection",
  async ({ label, item, parentItem }) => {
    await showPlayMenuForMediaItem(item, parentItem);
    const entries: ContextMenuItem[] = mockEventbusEmit.mock.calls[0][1].items;
    entries.find((x) => x.label === label)?.action?.();

    await vi.waitFor(() =>
      expect(mockToastError.mock.calls).toEqual([["play_failed"]]),
    );
  },
);

it("shows a toast when a queue item fails to play on a lost connection", async () => {
  mockStore.activePlayerQueue = playerQueue({ items: 5, current_index: 0 });

  const entries = getQueueItemMenuItems(queueItem(), 3);
  entries.find((x) => x.label === "play_now")?.action?.();

  await vi.waitFor(() =>
    expect(mockToastError.mock.calls).toEqual([["play_failed"]]),
  );
});
