/**
 * Tests for the "add to playlist" context menu action on a selection that
 * holds greyed-out items: those stay out and are counted, the rest is offered
 * to the add-to-playlist sheet.
 */
import { getContextMenuItems } from "@/layouts/default/ItemContextMenu.vue";
import type { User } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playlist } from "../fixtures/playlist";
import { providerInstance } from "../fixtures/providerInstance";
import { providerMapping } from "../fixtures/providerMapping";
import { track } from "../fixtures/track";
import { user } from "../fixtures/user";

const { apiMock, storeMock, mockEventbusEmit } = vi.hoisted(() => ({
  apiMock: {
    providers: {} as Record<string, unknown>,
    getProvider: vi.fn(),
    getLibraryItem: vi.fn(),
    players: {},
    state: { value: "initialized" },
  },
  storeMock: {
    currentUser: undefined as User | undefined,
    enabledPlugins: new Set<string>(),
  },
  mockEventbusEmit: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({
  default: apiMock,
  api: apiMock,
  ConnectionState: { INITIALIZED: "initialized" },
}));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope: () => true } }));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/plugins/eventbus", () => ({
  eventbus: { on: vi.fn(), off: vi.fn(), emit: mockEventbusEmit },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const spotifyTrack = (item_id: string, available = true) =>
  track({
    item_id,
    provider_mappings: [
      providerMapping({
        provider_domain: "spotify",
        provider_instance: "spotify--1",
        available,
      }),
    ],
  });

const parent = playlist({ item_id: "13" });

const addAction = async (items: ReturnType<typeof track>[]) =>
  (await getContextMenuItems(items, parent)).find(
    (item) => item.label === "add_playlist",
  );

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.getLibraryItem.mockResolvedValue(null);
  apiMock.providers = {
    "spotify--1": providerInstance({ domain: "spotify" }),
  };
  storeMock.currentUser = user({ user_id: "me" });
});

describe("add to playlist context menu action", () => {
  it("leaves greyed-out items out and counts them, also as the first item", async () => {
    const [grey, first, second] = [
      spotifyTrack("1", false),
      spotifyTrack("2"),
      spotifyTrack("3"),
    ];

    (await addAction([grey, first, second]))?.action?.();

    expect(mockEventbusEmit).toHaveBeenCalledWith("playlistdialog", {
      items: [first, second],
      parentItem: parent,
      unavailableCount: 1,
    });
  });

  it("is not offered when nothing in the selection can be played", async () => {
    expect(await addAction([spotifyTrack("1", false)])).toBeUndefined();
  });
});
