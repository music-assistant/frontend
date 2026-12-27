/**
 * The item context menu only offers the changes that the role of the user may
 * make.
 */
import {
  getContextMenuItems,
  getPlaybackContextMenuItems,
} from "@/layouts/default/ItemContextMenu.vue";
import {
  type ItemMapping,
  type MediaItemType,
  type MediaItemTypeOrItemMapping,
  MediaType,
  ProviderFeature,
  type Scope,
} from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { genre } from "../fixtures/genre";
import { playlist } from "../fixtures/playlist";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { providerMapping } from "../fixtures/providerMapping";
import { radio } from "../fixtures/radio";
import {
  BUILTIN_ROLE_SCOPES,
  OWN_SOURCES_ROLE_SCOPES,
  scopeChecker,
} from "../fixtures/scopes";
import { track } from "../fixtures/track";
import { album } from "../fixtures/album";
import {
  type DeleteConfirmationDialogEvent,
  eventbus,
} from "@/plugins/eventbus";
import { toast } from "vue-sonner";

const { apiMock, hasScope, i18nMock, storeMock, ConnectionLostError } =
  vi.hoisted(() => ({
    i18nMock: vi.fn((key: string, _args?: unknown[]) => key),
    apiMock: {
      providers: {
        "test_provider--1": { available: true, supported_features: [] },
        builtin: { available: true, supported_features: [] },
      } as Record<string, unknown>,
      getProvider: vi.fn(),
      getLibraryItem: vi.fn(),
      getCoreConfigValue: vi.fn(),
      markOlderEpisodesPlayed: vi.fn(),
      markEpisodesPlayed: vi.fn(),
      sendCommand: vi.fn(),
      providerManifests: {},
      players: {},
      state: { value: "initialized" },
    },
    hasScope: vi.fn<(scope: Scope) => boolean>(),
    storeMock: {
      activePlayer: undefined as object | undefined,
      enabledPlugins: new Set<string>(),
    },
    ConnectionLostError: class extends Error {},
  }));

vi.mock("@/plugins/api", () => ({
  default: apiMock,
  api: apiMock,
  ConnectionState: { INITIALIZED: "initialized" },
  ConnectionLostError,
}));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));
vi.mock("@/plugins/eventbus", () => ({
  eventbus: { on: vi.fn(), off: vi.fn(), emit: vi.fn() },
}));
vi.mock("@/plugins/i18n", () => ({ $t: i18nMock }));
vi.mock("vue-sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const LIBRARY_CHANGES = [
  "add_library",
  "remove_library",
  "favorites_add",
  "favorites_remove",
  "add_playlist",
  "remove_playlist",
  "mark_played",
  "mark_unplayed",
  "mark_older_played",
];

// a library track listed in a playlist the user may edit
const listedTrack = track({
  provider_mappings: [providerMapping({ in_library: true })],
});
const editablePlaylist = playlist({ item_id: "pl1", is_editable: true });

async function offeredLabels(
  items: MediaItemTypeOrItemMapping[],
  parentItem?: MediaItemType,
): Promise<string[]> {
  return (await getContextMenuItems(items, parentItem)).map(
    (item) => item.label,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  // the menu resolves the library counterpart before building its items
  apiMock.getLibraryItem.mockResolvedValue(null);
  apiMock.getCoreConfigValue.mockResolvedValue(false);
  storeMock.enabledPlugins.clear();
  storeMock.activePlayer = undefined;
});

describe("share links in the item context menu", () => {
  beforeEach(() => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
    storeMock.enabledPlugins.add("share_provider");
  });

  it.each([
    { kind: "track", makeItem: track },
    { kind: "album", makeItem: album },
    { kind: "playlist", makeItem: playlist },
  ])("does not offer Share for an unavailable $kind", async ({ makeItem }) => {
    const unavailable = makeItem({
      provider_mappings: [providerMapping({ available: false })],
    });
    expect(await offeredLabels([unavailable])).not.toContain(
      "share.open_preview",
    );
  });

  it("does not offer Share when the provider is unavailable or missing", async () => {
    const unavailable = track({
      provider_mappings: [
        providerMapping({ provider_instance: "removed-provider" }),
      ],
    });
    expect(await offeredLabels([unavailable])).not.toContain(
      "share.open_preview",
    );
  });

  it("continues to offer Share for an available track", async () => {
    const available = track({ provider_mappings: [providerMapping()] });
    expect(await offeredLabels([available])).toContain("share.open_preview");
  });

  it("does not open Share if the item becomes unavailable after opening its menu", async () => {
    const mapping = providerMapping();
    const available = track({ provider_mappings: [mapping] });
    const entries = await getContextMenuItems([available]);
    const share = entries.find((entry) => entry.label === "share.open_preview");
    expect(share).toBeDefined();
    mapping.available = false;
    await share?.action?.();
    expect(eventbus.emit).not.toHaveBeenCalledWith(
      "shareLinkPreview",
      expect.anything(),
    );
  });
});

describe("library changes in the item context menu", () => {
  // the menu verifies membership against the library copy of the item
  beforeEach(() => {
    apiMock.getLibraryItem.mockResolvedValue(listedTrack);
  });

  it("are offered to a member", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));

    expect(await offeredLabels([listedTrack], editablePlaylist)).toEqual(
      expect.arrayContaining([
        "remove_library",
        "favorites_add",
        "add_playlist",
        "remove_playlist",
      ]),
    );
  });

  it.each([
    { role: "a guest", scopes: BUILTIN_ROLE_SCOPES.guest },
    {
      role: "a role that manages only its own music sources",
      scopes: OWN_SOURCES_ROLE_SCOPES,
    },
  ])("are not offered to $role", async ({ scopes }) => {
    hasScope.mockImplementation(scopeChecker(scopes));

    const offered = await offeredLabels([listedTrack], editablePlaylist);

    expect(offered.filter((label) => LIBRARY_CHANGES.includes(label))).toEqual(
      [],
    );
  });
});

describe("marking older episodes as played", () => {
  const episode = podcastEpisode({ provider: "test_provider--1" });

  it("asks first, then marks them and tells how many", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
    apiMock.markOlderEpisodesPlayed.mockResolvedValue(3);
    const entries = await getContextMenuItems([episode]);

    await entries.find((x) => x.label === "mark_older_played")?.action?.();

    expect(apiMock.markOlderEpisodesPlayed).not.toHaveBeenCalled();
    expect(eventbus.emit).toHaveBeenCalledOnce();
    const [name, dialog] = vi.mocked(eventbus.emit).mock
      .lastCall as unknown as [string, DeleteConfirmationDialogEvent];
    expect(name).toBe("deleteConfirmationDialog");
    await dialog.onConfirm?.();
    expect(apiMock.markOlderEpisodesPlayed).toHaveBeenCalledWith(episode);
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("mark_older_played_done"),
    );
  });

  it.each([
    { duration: 900, notices: [] },
    { duration: 5000, notices: [["background_tasks.toast.added"]] },
  ])(
    "tells that it runs in the background when it takes $duration ms",
    async ({ duration, notices }) => {
      vi.useFakeTimers();
      onTestFinished(() => void vi.useRealTimers());
      hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
      apiMock.markOlderEpisodesPlayed.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve(3), duration)),
      );
      const entries = await getContextMenuItems([episode]);
      await entries.find((x) => x.label === "mark_older_played")?.action?.();
      const [, dialog] = vi.mocked(eventbus.emit).mock.lastCall as unknown as [
        string,
        DeleteConfirmationDialogEvent,
      ];

      await dialog.onConfirm?.();
      await vi.advanceTimersByTimeAsync(10000);

      expect(vi.mocked(toast.info).mock.calls).toEqual(notices);
      expect(toast.success).toHaveBeenCalledOnce();
    },
  );

  it("is not offered to a guest", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.guest));

    expect(await offeredLabels([episode])).not.toContain("mark_older_played");
  });
});

describe("marking a selection of episodes as played", () => {
  it("sends them in batches and counts the ones that failed", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
    storeMock.activePlayer = {};
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    apiMock.markEpisodesPlayed
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new ConnectionLostError());
    const selection = Array.from({ length: 30 }, (_, i) =>
      podcastEpisode({
        item_id: String(i),
        provider_mappings: [providerMapping()],
      }),
    );
    const entries = await getPlaybackContextMenuItems(selection);

    await entries.find((x) => x.label === "mark_played")?.action?.();

    expect(
      apiMock.markEpisodesPlayed.mock.calls.map(([batch, played]) => [
        batch.length,
        played,
      ]),
    ).toEqual([
      [25, true],
      [5, true],
    ]);
    expect(i18nMock).toHaveBeenCalledWith("mark_played_partial_failure", [5]);
  });
});

describe("genre management in the item context menu", () => {
  const genres = [genre({ item_id: "g1" }), genre({ item_id: "g2" })];

  it("is offered to an admin", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));

    expect(await offeredLabels(genres)).toEqual(
      expect.arrayContaining(["merge_into", "delete_genre"]),
    );
  });

  it("keeps the menu when reading the genre setting fails", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    apiMock.getCoreConfigValue.mockRejectedValueOnce(new ConnectionLostError());

    expect(await offeredLabels(genres)).toContain("delete_genre");
  });

  it("leaves out merging while genres are kept exactly as tagged", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    apiMock.getCoreConfigValue.mockResolvedValue(true);

    const offered = await offeredLabels(genres);

    expect(offered).not.toContain("merge_into");
    expect(offered).toContain("delete_genre");
  });

  it("is not offered to a member", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));

    const offered = await offeredLabels(genres);

    expect(offered).not.toContain("merge_into");
    expect(offered).not.toContain("delete_genre");
  });
});

describe("library management in the item context menu", () => {
  const LIBRARY_MANAGEMENT = [
    "update_metadata",
    "refresh_item",
    "map_provider_mapping",
    "link_to_genre",
    "edit_track",
    "edit_radio",
  ];
  // library items as their details pages show them, added through the builtin provider
  const builtinMapping = providerMapping({
    provider_domain: "builtin",
    provider_instance: "builtin",
  });
  const libraryTrack = track({
    item_id: "5",
    provider_mappings: [builtinMapping],
  });
  const libraryRadio = radio({
    item_id: "6",
    provider_mappings: [builtinMapping],
  });
  // the track as a music source lists it, to map onto the library track
  const sourceTrack = track({
    item_id: "p1",
    provider: "test_provider--1",
    provider_mappings: [providerMapping()],
  });

  beforeEach(() => {
    apiMock.getProvider.mockReturnValue({
      supported_features: [
        ProviderFeature.LIBRARY_TRACKS_EDIT,
        ProviderFeature.LIBRARY_RADIOS_EDIT,
      ],
    });
  });

  async function offeredManagement(): Promise<string[]> {
    const offered = [
      ...(await offeredLabels([libraryTrack], libraryTrack)),
      ...(await offeredLabels([libraryRadio], libraryRadio)),
      ...(await offeredLabels([sourceTrack], libraryTrack)),
    ];
    return LIBRARY_MANAGEMENT.filter((label) => offered.includes(label));
  }

  it("is offered to an admin", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));

    expect(await offeredManagement()).toEqual(LIBRARY_MANAGEMENT);
  });

  it.each([
    { role: "a member", scopes: BUILTIN_ROLE_SCOPES.user },
    { role: "a guest", scopes: BUILTIN_ROLE_SCOPES.guest },
  ])("is not offered to $role", async ({ scopes }) => {
    hasScope.mockImplementation(scopeChecker(scopes));

    expect(await offeredManagement()).toEqual([]);
  });

  // episodes are fetched from the provider on every view, never stored
  it("leaves the metadata and refresh entries off an episode's own page", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    const episode = podcastEpisode({
      provider: "test_provider--1",
      provider_mappings: [providerMapping()],
    });

    const offered = await offeredLabels([episode], episode);

    expect(offered).not.toContain("update_metadata");
    expect(offered).not.toContain("refresh_item");
  });
});

describe("mapping a source item onto a library item", () => {
  const libraryTrack = track({ item_id: "5" });

  beforeEach(() => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    apiMock.getProvider.mockReturnValue({ supported_features: [] });
  });

  // the server converts SMB and NFS sources into Local files, keeping their ids
  it("maps an item of a converted source that is not loaded as Local files", async () => {
    const sourceItem = {
      item_id: "Artist/track.flac",
      provider: "filesystem_smb--fyQZakP3",
      name: "Track",
      media_type: MediaType.TRACK,
      available: true,
    } as ItemMapping;

    const entry = (await getContextMenuItems([sourceItem], libraryTrack)).find(
      (item) => item.label === "map_provider_mapping",
    );
    await entry?.action?.();

    expect(apiMock.sendCommand).toHaveBeenCalledWith(
      "music/add_provider_mapping",
      {
        media_type: MediaType.TRACK,
        db_id: "5",
        mapping: {
          provider_instance: "filesystem_smb--fyQZakP3",
          provider_domain: "filesystem_local",
          item_id: "Artist/track.flac",
          available: true,
        },
      },
    );
  });
});

describe("creating an AI Radio show from a playlist", () => {
  const RUN_WITH = "providers.ai_radio.context.run_with";

  beforeEach(() => {
    storeMock.enabledPlugins.add("ai_radio");
  });

  it("is offered to an admin", async () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));

    expect(await offeredLabels([playlist()])).toContain(RUN_WITH);
  });

  it.each([
    { role: "a member", scopes: BUILTIN_ROLE_SCOPES.user },
    { role: "a guest", scopes: BUILTIN_ROLE_SCOPES.guest },
  ])("is not offered to $role", async ({ scopes }) => {
    hasScope.mockImplementation(scopeChecker(scopes));

    expect(await offeredLabels([playlist()])).not.toContain(RUN_WITH);
  });
});
