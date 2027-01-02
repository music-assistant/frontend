import { handlePlayVersionBtnClick } from "@/helpers/media_item_actions";
import { album } from "../fixtures/album";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { playMedia, showPlayMenu, store } = vi.hoisted(() => ({
  playMedia: vi.fn(),
  showPlayMenu: vi.fn(),
  store: {
    activePlayer: undefined as
      { available: boolean; player_id: string } | undefined,
  },
}));

vi.mock("@/plugins/api", () => ({ default: {}, api: {} }));
vi.mock("@/plugins/store", () => ({ store }));
vi.mock("@/plugins/router", () => ({ default: { push: vi.fn() } }));
vi.mock("@/helpers/play_media", () => ({
  playMedia,
  reportPlayError: vi.fn(),
}));
vi.mock("@/layouts/default/ItemContextMenu.vue", () => ({
  showContextMenuForMediaItem: vi.fn(),
  showPlayMenuForMediaItem: showPlayMenu,
}));

const VERSION_URI = "test_provider--1://album/2";

beforeEach(() => {
  vi.clearAllMocks();
  showPlayMenu.mockResolvedValue(undefined);
});

describe("handlePlayVersionBtnClick", () => {
  it("plays exactly that version the server's default way", () => {
    store.activePlayer = { available: true, player_id: "player-1" };

    handlePlayVersionBtnClick(album(), VERSION_URI, 10, 20);

    expect(playMedia.mock.calls).toEqual([
      [VERSION_URI, undefined, { pin_source: true }],
    ]);
    expect(showPlayMenu).not.toHaveBeenCalled();
  });

  it.each([undefined, { available: false, player_id: "player-1" }])(
    "opens the play menu for that version without a usable player (%o)",
    (activePlayer) => {
      store.activePlayer = activePlayer;

      handlePlayVersionBtnClick(album(), VERSION_URI, 10, 20);

      expect(playMedia).not.toHaveBeenCalled();
      const [item, , posX, posY] = showPlayMenu.mock.calls[0];
      expect([item.uri, posX, posY]).toEqual([VERSION_URI, 10, 20]);
      expect(showPlayMenu.mock.calls[0].at(-1)).toBe(true);
    },
  );
});
