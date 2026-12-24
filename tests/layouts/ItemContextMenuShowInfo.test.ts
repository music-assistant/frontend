/**
 * The item context menu opens the page of an item that a click plays, since
 * the click itself no longer does.
 */
import { CLICK_ACTION_PREFERENCES } from "@/composables/clickActions";
import { getContextMenuItems } from "@/layouts/default/ItemContextMenu.vue";
import {
  type MediaItemType,
  MediaType,
  type Scope,
} from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { genre } from "../fixtures/genre";
import { playlist } from "../fixtures/playlist";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { providerMapping } from "../fixtures/providerMapping";
import { radio } from "../fixtures/radio";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";
import { track } from "../fixtures/track";

const { apiMock, hasScope, routerPush } = vi.hoisted(() => ({
  apiMock: {
    providers: {
      "test_provider--1": { available: true, supported_features: [] },
    } as Record<string, unknown>,
    getLibraryItem: vi.fn(),
    providerManifests: {},
    players: {},
  },
  hasScope: vi.fn<(scope: Scope) => boolean>(),
  routerPush: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({ default: apiMock, api: apiMock }));
vi.mock("@/plugins/store", () => ({
  store: { enabledPlugins: new Set<string>() },
}));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));
vi.mock("@/plugins/eventbus", () => ({
  eventbus: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("@/plugins/router", () => ({ default: { push: routerPush } }));

const ITEMS: Record<string, MediaItemType> = {
  [MediaType.ARTIST]: artist({ provider_mappings: [providerMapping()] }),
  [MediaType.ALBUM]: album({ provider_mappings: [providerMapping()] }),
  [MediaType.PLAYLIST]: playlist({ provider_mappings: [providerMapping()] }),
  [MediaType.GENRE]: genre(),
  [MediaType.TRACK]: track({ provider_mappings: [providerMapping()] }),
  [MediaType.RADIO]: radio({ provider_mappings: [providerMapping()] }),
  [MediaType.PODCAST_EPISODE]: podcastEpisode({
    provider_mappings: [providerMapping()],
  }),
};

beforeEach(() => {
  vi.clearAllMocks();
  hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
  apiMock.getLibraryItem.mockResolvedValue(null);
});

describe("show info in the item context menu", () => {
  it.each(CLICK_ACTION_PREFERENCES.map(({ mediaType }) => mediaType))(
    "is offered for a %s, whose click may play it",
    async (mediaType) => {
      const labels = (await getContextMenuItems([ITEMS[mediaType]])).map(
        (item) => item.label,
      );
      expect(labels).toContain("show_info");
    },
  );

  it("opens the page of a radio station", async () => {
    const station = ITEMS[MediaType.RADIO];
    const items = await getContextMenuItems([station]);
    items.find((item) => item.label === "show_info")?.action?.();

    expect(routerPush).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "radio",
        params: { itemId: station.item_id, provider: station.provider },
      }),
    );
  });
});
