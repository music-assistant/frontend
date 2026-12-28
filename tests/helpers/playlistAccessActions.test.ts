/**
 * Tests for the context menu actions that depend on who may manage a playlist.
 *
 * Sharing is offered for a single Music Assistant playlist to its owner and to
 * a library manager, from a listing as well as from the details page; editing
 * and removing a personal playlist are offered to them only. Editing a playlist
 * without an owner is offered to any member who may change the library.
 */
import {
  getContextMenuItems,
  type ContextMenuItem,
} from "@/layouts/default/ItemContextMenu.vue";
import {
  type ItemMapping,
  MediaType,
  ProviderFeature,
  ProviderSharing,
  ProviderType,
  type Scope,
  type User,
} from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playlist } from "../fixtures/playlist";
import { providerInstance } from "../fixtures/providerInstance";
import { providerMapping } from "../fixtures/providerMapping";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";
import { track } from "../fixtures/track";
import { user } from "../fixtures/user";

const { apiMock, authMock, storeMock, mockEventbusEmit } = vi.hoisted(() => ({
  apiMock: {
    providers: {} as Record<string, unknown>,
    getProvider: vi.fn(),
    getLibraryItem: vi.fn(),
    providerManifests: {},
    players: {},
    state: { value: "initialized" },
  },
  authMock: {
    hasScope: vi.fn<(scope: Scope) => boolean>(),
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
vi.mock("@/plugins/auth", () => ({ authManager: authMock }));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/plugins/eventbus", () => ({
  eventbus: {
    on: vi.fn(),
    off: vi.fn(),
    emit: mockEventbusEmit,
  },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const maPlaylist = (owner: string) =>
  playlist({
    is_editable: true,
    provider_mappings: [
      providerMapping({ provider_domain: "builtin", in_library: true }),
    ],
    access: {
      owner,
      sharing: ProviderSharing.PRIVATE,
      shared_users: [],
      collaborative: false,
    },
  });

// a Music Assistant playlist with no access record: it belongs to nobody, so
// anyone allowed to change the library may edit it
const ownerlessPlaylist = () =>
  playlist({
    is_editable: true,
    provider_mappings: [
      providerMapping({ provider_domain: "builtin", in_library: true }),
    ],
    access: null,
  });

const shareAction = (items: ContextMenuItem[]): ContextMenuItem | undefined =>
  items.find((x) => x.label === "share_playlist");

beforeEach(() => {
  vi.clearAllMocks();
  // the menu resolves the library counterpart before building its items
  apiMock.getLibraryItem.mockResolvedValue(null);
  // a member, who may change the library but does not manage all of it
  authMock.hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
  storeMock.currentUser = user({ user_id: "me" });
  apiMock.providers = {
    builtin: {
      type: ProviderType.MUSIC,
      domain: "builtin",
      instance_id: "builtin",
      supported_features: [],
      available: true,
    },
  };
  apiMock.getProvider.mockImplementation((id: string) => apiMock.providers[id]);
});

describe("share playlist context menu action", () => {
  it("is offered to the owner from a listing and opens the dialog", async () => {
    const item = maPlaylist("me");
    const items = await getContextMenuItems([item]);

    shareAction(items)?.action?.();

    expect(mockEventbusEmit).toHaveBeenCalledWith("playlistAccessDialog", {
      playlist: item,
    });
  });

  it("shares the library playlist of an item opened from Browse", async () => {
    const libraryPlaylist = maPlaylist("me");
    apiMock.getLibraryItem.mockResolvedValue(libraryPlaylist);
    const browsed = playlist({
      provider: "builtin",
      provider_mappings: libraryPlaylist.provider_mappings,
      access: null,
    });
    const items = await getContextMenuItems([browsed]);

    shareAction(items)?.action?.();

    expect(mockEventbusEmit).toHaveBeenCalledWith("playlistAccessDialog", {
      playlist: libraryPlaylist,
    });
  });

  it("is offered to a library manager for another member's playlist", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.admin),
    );
    const items = await getContextMenuItems([maPlaylist("other")]);

    expect(shareAction(items)).toBeDefined();
  });

  it("is not offered to another member", async () => {
    const items = await getContextMenuItems([maPlaylist("other")]);

    expect(shareAction(items)).toBeUndefined();
  });

  it("is not offered to an owner whose role may not change the library", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.guest),
    );
    const items = await getContextMenuItems([maPlaylist("me")]);

    expect(shareAction(items)).toBeUndefined();
  });

  it("is not offered for a playlist of a music source", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.admin),
    );
    const item = playlist({
      provider_mappings: [providerMapping({ provider_domain: "spotify" })],
    });
    const items = await getContextMenuItems([item]);

    expect(shareAction(items)).toBeUndefined();
  });

  it("leaves a playlist mapping without provider mappings alone", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.admin),
    );
    const mapping = {
      item_id: "1",
      provider: "library",
      name: "Playlist",
      media_type: MediaType.PLAYLIST,
      uri: "library://playlist/1",
      available: true,
    } as unknown as ItemMapping;
    const items = await getContextMenuItems([mapping]);

    expect(shareAction(items)).toBeUndefined();
  });
});

describe("edit and remove for a personal playlist", () => {
  const labels = (items: ContextMenuItem[]) => items.map((x) => x.label);

  beforeEach(() => {
    apiMock.providers.builtin = {
      ...(apiMock.providers.builtin as object),
      supported_features: [ProviderFeature.LIBRARY_PLAYLISTS_EDIT],
    };
  });

  it("are offered to the owner on the details page", async () => {
    const item = maPlaylist("me");
    apiMock.getLibraryItem.mockResolvedValue(item);
    const labels_ = labels(await getContextMenuItems([item], item));

    expect(labels_).toContain("edit_playlist");
    expect(labels_).toContain("remove_library");
  });

  it("is not offered for a selection that includes another member's playlist", async () => {
    const labels_ = labels(
      await getContextMenuItems([maPlaylist("me"), maPlaylist("other")]),
    );

    expect(labels_).not.toContain("remove_library");
  });

  it("are not offered to another member it is shared with", async () => {
    const item = maPlaylist("other");
    apiMock.getLibraryItem.mockResolvedValue(item);
    const labels_ = labels(await getContextMenuItems([item], item));

    expect(labels_).not.toContain("edit_playlist");
    expect(labels_).not.toContain("remove_library");
  });

  it("removal follows the library playlist of an item opened from Browse", async () => {
    const libraryPlaylist = maPlaylist("other");
    apiMock.getLibraryItem.mockResolvedValue(libraryPlaylist);
    const browsed = playlist({
      provider: "builtin",
      provider_mappings: libraryPlaylist.provider_mappings,
      access: null,
    });
    const labels_ = labels(await getContextMenuItems([browsed]));

    expect(labels_).not.toContain("remove_library");
  });
});

describe("actions on a music source owned by somebody else", () => {
  const labels = (items: ContextMenuItem[]) => items.map((x) => x.label);
  const playlistOn = (instance: string) =>
    playlist({
      is_editable: true,
      provider_mappings: [
        providerMapping({
          provider_domain: "tidal",
          provider_instance: instance,
          in_library: true,
        }),
      ],
    });
  const tidal = (instance_id: string, owner: string) =>
    providerInstance({
      domain: "tidal",
      instance_id,
      supported_features: [
        ProviderFeature.PLAYLIST_TRACKS_EDIT,
        ProviderFeature.PLAYLIST_TRACKS_MOVE,
      ],
      owner,
    });

  beforeEach(() => {
    // no role makes up for not owning the source
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.admin),
    );
    apiMock.providers.mine = tidal("mine", "me");
    apiMock.providers.theirs = tidal("theirs", "other");
  });

  it("leaves out changing the playlist's items", async () => {
    const actions = [
      "remove_playlist",
      "playlist_move_to_top",
      "playlist_move_to_bottom",
    ];
    const offered = async (instance: string) =>
      labels(
        await getContextMenuItems(
          [track({ position: 2 }), track({ position: 3 })],
          playlistOn(instance),
        ),
      ).filter((label) => actions.includes(label));

    expect(await offered("mine")).toEqual(actions);
    expect(await offered("theirs")).toEqual([]);
  });

  it("leaves out removal from the library", async () => {
    apiMock.getLibraryItem.mockResolvedValue(playlistOn("theirs"));

    expect(
      labels(await getContextMenuItems([playlistOn("theirs")])),
    ).not.toContain("remove_library");
  });

  it("leaves out removal for a selection that includes such an item", async () => {
    expect(
      labels(
        await getContextMenuItems([playlistOn("mine"), playlistOn("mine")]),
      ),
    ).toContain("remove_library");
    expect(
      labels(
        await getContextMenuItems([playlistOn("mine"), playlistOn("theirs")]),
      ),
    ).not.toContain("remove_library");
  });
});

describe("edit for a playlist without an owner", () => {
  const labels = (items: ContextMenuItem[]) => items.map((x) => x.label);

  beforeEach(() => {
    apiMock.providers.builtin = {
      ...(apiMock.providers.builtin as object),
      supported_features: [ProviderFeature.LIBRARY_PLAYLISTS_EDIT],
    };
  });

  it("is offered to a member who may change the library", async () => {
    const item = ownerlessPlaylist();
    const labels_ = labels(await getContextMenuItems([item], item));

    expect(labels_).toContain("edit_playlist");
  });

  it("is not offered to a guest who may not", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.guest),
    );
    const item = ownerlessPlaylist();
    const labels_ = labels(await getContextMenuItems([item], item));

    expect(labels_).not.toContain("edit_playlist");
  });
});
