/**
 * Creating a playlist from the add-to-playlist sheet asks for its name in the
 * app's own dialog, and adds the selected items, or a whole queue, to what it
 * creates.
 */
import AddToPlaylistDialog from "@/layouts/default/AddToPlaylistDialog.vue";
import {
  MediaType,
  ProviderFeature,
  ProviderSharing,
  type User,
} from "@/plugins/api/interfaces";
import { eventbus, type PlaylistDialogEvent } from "@/plugins/eventbus";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { playlist } from "../fixtures/playlist";
import { providerInstance } from "../fixtures/providerInstance";
import { providerMapping } from "../fixtures/providerMapping";
import { queueItem } from "../fixtures/queueItem";
import { track } from "../fixtures/track";
import { user } from "../fixtures/user";

const { apiMock, authMock, storeMock } = vi.hoisted(() => ({
  apiMock: {
    providers: {} as Record<string, unknown>,
    addPlaylistTracks: vi.fn(),
    createPlaylist: vi.fn(),
    getLibraryPlaylists: vi.fn(),
    getProvider: vi.fn(),
    getPlayerQueueItems: vi.fn(),
    queueCommandAddToPlaylist: vi.fn(),
  },
  authMock: { hasScope: vi.fn(() => true) },
  storeMock: {
    dialogActive: false,
    currentUser: undefined as User | undefined,
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/auth", () => ({ authManager: authMock }));
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, count?: number) =>
    count === undefined ? key : `${key}:${count}`,
}));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/components/MediaItemThumb.vue", () => ({
  default: { name: "MediaItemThumb", template: "<div />" },
}));
vi.mock("@/components/ProviderIcon.vue", () => ({
  default: { name: "ProviderIcon", template: "<div />" },
}));

const builtin = {
  instance_id: "builtin--1",
  domain: "builtin",
  name: "Builtin",
  available: true,
  is_streaming_provider: false,
  supported_features: [
    ProviderFeature.PLAYLIST_CREATE,
    ProviderFeature.PLAYLIST_TRACKS_EDIT,
  ],
};

const nativePrompt = vi.fn();

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  authMock.hasScope.mockReturnValue(true);
  storeMock.currentUser = undefined;
  apiMock.providers = { "builtin--1": builtin };
  apiMock.getLibraryPlaylists.mockResolvedValue([]);
  apiMock.getProvider.mockReturnValue(builtin);
  apiMock.createPlaylist.mockResolvedValue(playlist({ item_id: "42" }));
  nativePrompt.mockReset();
  // the test environment has no window.prompt, so a native popup would throw
  // here; the stub turns that into a readable assertion instead
  vi.stubGlobal("prompt", nativePrompt);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AddToPlaylistDialog creating a playlist", () => {
  it("asks for the name in its own dialog and fills the new playlist", async () => {
    const wrapper = await openSheet();
    expect(wrapper.find(".name-dialog").exists()).toBe(false);

    await wrapper.get(".playlist-list button").trigger("click");

    expect(nativePrompt).not.toHaveBeenCalled();
    expect(wrapper.find(".name-dialog").exists()).toBe(true);
    // a playlist without a name cannot be created
    expect(createButton(wrapper)?.attributes("disabled")).toBeDefined();

    await wrapper.get(".name-dialog input").setValue("Road trip");
    expect(createButton(wrapper)?.attributes("disabled")).toBeUndefined();
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(apiMock.createPlaylist).toHaveBeenCalledWith(
      "Road trip",
      "builtin--1",
      [MediaType.TRACK],
    );
    expect(apiMock.addPlaylistTracks).toHaveBeenCalledWith(
      "42",
      ["library://track/1"],
      undefined,
      undefined,
    );
    // both the name dialog and the sheet behind it are done
    expect(wrapper.find(".name-dialog").exists()).toBe(false);
    expect(wrapper.find(".playlist-sheet").exists()).toBe(false);
  });

  it("creates nothing while the name is only whitespace", async () => {
    const wrapper = await openSheet();
    await wrapper.get(".playlist-list button").trigger("click");

    await wrapper.get(".name-dialog input").setValue("   ");
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(apiMock.createPlaylist).not.toHaveBeenCalled();
    expect(wrapper.find(".name-dialog").exists()).toBe(true);
  });
});

describe("AddToPlaylistDialog adding selected items", () => {
  const items = [track({ item_id: "1" }), track({ item_id: "2" })];
  const uris = items.map((item) => item.uri);

  const addToRoadTrip = async (event: Partial<PlaylistDialogEvent>) => {
    apiMock.getLibraryPlaylists.mockResolvedValue([
      targetPlaylist("5", "Road trip", "Alice"),
    ]);
    const wrapper = await openSheet({ items, ...event });
    await wrapper.get(".playlist-list button").trigger("click");
  };

  it("names the playlist they were picked from", async () => {
    const parentItem = playlist({ item_id: "13" });
    await addToRoadTrip({ parentItem });

    expect(apiMock.addPlaylistTracks).toHaveBeenCalledWith(
      "5",
      uris,
      parentItem.uri,
      undefined,
    );
  });

  it.each([
    ["album", album({ item_id: "13" })],
    ["artist", artist({ item_id: "13" })],
  ])("names no source for items of an %s", async (_type, parentItem) => {
    await addToRoadTrip({ parentItem });

    expect(apiMock.addPlaylistTracks).toHaveBeenCalledWith(
      "5",
      uris,
      undefined,
      undefined,
    );
  });

  it("tells how many greyed-out items were left out", async () => {
    await addToRoadTrip({ unavailableCount: 3 });

    expect(apiMock.addPlaylistTracks).toHaveBeenCalledWith(
      "5",
      uris,
      undefined,
      "playlist_unavailable_left_out:3",
    );
  });
});

describe("AddToPlaylistDialog adding a queue", () => {
  const queueEvent = { items: [], queueId: "queue-1" };

  beforeEach(() => {
    apiMock.getPlayerQueueItems.mockResolvedValue([
      queueItem({ media_item: track({ item_id: "7" }) }),
    ]);
  });

  it("adds the whole queue to the picked playlist", async () => {
    apiMock.getLibraryPlaylists.mockResolvedValue([
      targetPlaylist("5", "Road trip", "Alice"),
    ]);
    const wrapper = await openSheet(queueEvent);

    // the queue's first item decides which playlists can take it
    expect(apiMock.getPlayerQueueItems).toHaveBeenCalledWith("queue-1", 1, 0);
    expect(wrapper.text()).toContain("add_queue_to_playlist");
    expect(rowTitles(wrapper)).toEqual(["Road trip", "new_playlist"]);

    await wrapper.get(".playlist-list button").trigger("click");

    expect(apiMock.queueCommandAddToPlaylist).toHaveBeenCalledWith(
      "queue-1",
      "5",
    );
    expect(apiMock.addPlaylistTracks).not.toHaveBeenCalled();
    expect(wrapper.find(".playlist-sheet").exists()).toBe(false);
  });

  it("adds the whole queue to a new playlist", async () => {
    const wrapper = await openSheet(queueEvent);

    await wrapper.get(".playlist-list button").trigger("click");
    await wrapper.get(".name-dialog input").setValue("Road trip");
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(apiMock.createPlaylist).toHaveBeenCalledWith(
      "Road trip",
      "builtin--1",
      [MediaType.TRACK],
    );
    expect(apiMock.queueCommandAddToPlaylist).toHaveBeenCalledWith(
      "queue-1",
      "42",
    );
    expect(apiMock.addPlaylistTracks).not.toHaveBeenCalled();
  });

  it("adds items again after it was opened for a queue", async () => {
    apiMock.getLibraryPlaylists.mockResolvedValue([
      targetPlaylist("5", "Road trip", "Alice"),
    ]);
    const wrapper = await openSheet(queueEvent);

    eventbus.emit("playlistdialog", { items: [track({ item_id: "1" })] });
    await flushPromises();
    await wrapper.get(".playlist-list button").trigger("click");

    expect(wrapper.text()).not.toContain("add_queue_to_playlist");
    expect(apiMock.addPlaylistTracks).toHaveBeenCalledWith(
      "5",
      ["library://track/1"],
      undefined,
      undefined,
    );
    expect(apiMock.queueCommandAddToPlaylist).not.toHaveBeenCalled();
  });
});

describe("AddToPlaylistDialog with a large library", () => {
  it("offers a playlist beyond the first page of the library", async () => {
    // the server sends 500 rows unless asked otherwise
    const serverDefaultLimit = 500;
    const library = [
      ...Array.from({ length: serverDefaultLimit }, (_, index) =>
        playlist({ item_id: `ro-${index}`, is_editable: false }),
      ),
      targetPlaylist("501", "Road trip", ""),
    ];
    apiMock.getLibraryPlaylists.mockImplementation(
      async (_favorite, _search, limit = serverDefaultLimit, offset = 0) =>
        library.slice(offset, offset + limit),
    );

    const wrapper = await openSheet();

    expect(rowTitles(wrapper)).toEqual(["Road trip", "new_playlist"]);
  });
});

describe("AddToPlaylistDialog search", () => {
  beforeEach(() => {
    apiMock.getLibraryPlaylists.mockResolvedValue([
      targetPlaylist("1", "Road trip", "Alice"),
      targetPlaylist("2", "Workout", "Bob"),
      targetPlaylist("3", "Chill", "alice"),
    ]);
  });

  it("narrows the list by playlist name or owner", async () => {
    const wrapper = await openSheet();

    await searchInput(wrapper).setValue("alice");
    expect(rowTitles(wrapper)).toEqual(["Road trip", "Chill", "new_playlist"]);

    await searchInput(wrapper).setValue("WORK");
    expect(rowTitles(wrapper)).toEqual(["Workout", "new_playlist"]);
  });

  it("says so when nothing matches but still offers a new playlist", async () => {
    const wrapper = await openSheet();

    await searchInput(wrapper).setValue("jazz");

    expect(rowTitles(wrapper)).toEqual(["new_playlist"]);
    expect(wrapper.text()).toContain("no_content_filter");
  });

  it("starts with an empty search each time it opens", async () => {
    const wrapper = await openSheet();
    await searchInput(wrapper).setValue("work");

    eventbus.emit("playlistdialog", { items: [track({ item_id: "1" })] });
    await flushPromises();

    expect((searchInput(wrapper).element as HTMLInputElement).value).toBe("");
    expect(rowTitles(wrapper)).toHaveLength(4);
  });
});

describe("AddToPlaylistDialog for a member who does not manage the library", () => {
  beforeEach(() => {
    authMock.hasScope.mockReturnValue(false);
    storeMock.currentUser = user({ user_id: "member" });
    apiMock.providers = {
      "builtin--1": builtin,
      "spotify--1": {
        instance_id: "spotify--1",
        domain: "spotify",
        name: "Spotify",
        available: true,
        is_streaming_provider: true,
        supported_features: [ProviderFeature.PLAYLIST_TRACKS_EDIT],
      },
    };
  });

  it("lists the playlists without a record and the member's own", async () => {
    // a library listing sends summaries, which leave out the access key of a
    // playlist without a record instead of sending null
    const streaming = playlist({
      item_id: "1",
      name: "Streaming mix",
      is_editable: true,
      provider_mappings: [
        providerMapping({
          provider_domain: "spotify",
          provider_instance: "spotify--1",
        }),
      ],
    });
    delete streaming.access;
    const recordFor = (owner: string) => ({
      owner,
      sharing: ProviderSharing.PRIVATE,
      shared_users: [],
      collaborative: false,
    });
    apiMock.getLibraryPlaylists.mockResolvedValue([
      streaming,
      { ...targetPlaylist("2", "Mine", ""), access: recordFor("member") },
      { ...targetPlaylist("3", "Not mine", ""), access: recordFor("other") },
    ]);

    const wrapper = await openSheet();

    expect(rowTitles(wrapper)).toEqual([
      "Streaming mix",
      "Mine",
      "new_playlist",
    ]);
  });
});

describe("AddToPlaylistDialog with music sources of several users", () => {
  const source = (id: string, name: string, owner: string | null) =>
    providerInstance({
      instance_id: id,
      domain: "spotify",
      name,
      is_streaming_provider: true,
      supported_features: [
        ProviderFeature.PLAYLIST_CREATE,
        ProviderFeature.PLAYLIST_TRACKS_EDIT,
      ],
      owner,
    });
  const playlistOn = (id: string, name: string, instance: string) => ({
    ...targetPlaylist(id, name, ""),
    provider_mappings: [
      providerMapping({
        provider_domain: "spotify",
        provider_instance: instance,
      }),
    ],
  });

  it("only offers what the user may write to, also as a library manager", async () => {
    storeMock.currentUser = user({ user_id: "me" });
    apiMock.providers = {
      "builtin--1": builtin,
      mine: source("mine", "Mine", "me"),
      theirs: source("theirs", "Theirs", "other"),
      household: source("household", "Household", null),
    };
    apiMock.getLibraryPlaylists.mockResolvedValue([
      playlistOn("1", "On theirs", "theirs"),
      playlistOn("2", "On mine", "mine"),
      playlistOn("3", "On household", "household"),
    ]);

    const wrapper = await openSheet();

    expect(rowTitles(wrapper)).toEqual([
      "On mine",
      "On household",
      // one for each of Builtin, Mine and Household
      "new_playlist",
      "new_playlist",
      "new_playlist",
    ]);
  });
});

const passthroughStub = { template: "<div><slot /></div>" };
// the real dialog and sheet only mount their content while they are open, so
// the stubs do too
const openOnlyStub = (className: string) => ({
  props: ["open"],
  emits: ["update:open"],
  template: `<div v-if="open" class="${className}"><slot /></div>`,
});

async function openSheet(
  event: PlaylistDialogEvent = { items: [track({ item_id: "1" })] },
) {
  const wrapper = mount(AddToPlaylistDialog, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        Button: { template: "<button><slot /></button>" },
        Dialog: openOnlyStub("name-dialog"),
        DialogContent: passthroughStub,
        DialogFooter: passthroughStub,
        DialogHeader: passthroughStub,
        DialogTitle: passthroughStub,
        Input: {
          props: ["modelValue"],
          emits: ["update:modelValue"],
          template:
            '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        ScrollArea: passthroughStub,
        SearchInput: {
          props: ["modelValue"],
          emits: ["update:modelValue"],
          template:
            '<input class="search-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
        Separator: true,
        Sheet: openOnlyStub("playlist-sheet"),
        SheetContent: passthroughStub,
        SheetDescription: passthroughStub,
        SheetHeader: passthroughStub,
        SheetTitle: passthroughStub,
      },
    },
  });
  eventbus.emit("playlistdialog", event);
  await flushPromises();
  return wrapper;
}

function createButton(wrapper: Awaited<ReturnType<typeof openSheet>>) {
  return wrapper
    .findAll(".name-dialog button")
    .find((button) => button.text() === "create");
}

function targetPlaylist(item_id: string, name: string, owner: string) {
  return playlist({
    item_id,
    name,
    owner,
    is_editable: true,
    provider_mappings: [
      providerMapping({
        provider_domain: "builtin",
        provider_instance: "builtin--1",
      }),
    ],
  });
}

function searchInput(wrapper: Awaited<ReturnType<typeof openSheet>>) {
  return wrapper.get(".playlist-sheet .search-input");
}

function rowTitles(wrapper: Awaited<ReturnType<typeof openSheet>>) {
  return wrapper
    .findAll(".playlist-list button .font-medium")
    .map((title) => title.text());
}
