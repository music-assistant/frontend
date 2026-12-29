import {
  MediaType,
  type PlaylistAccess,
  type ProviderInstance,
  ProviderSharing,
  UserRole,
} from "@/plugins/api/interfaces";
import { SMART_PLAYLIST_PROVIDER_DOMAIN } from "@/components/smart_playlist/constants";
import { describe, expect, it } from "vitest";
import { playlist } from "../../tests/fixtures/playlist";
import { providerInstance } from "../../tests/fixtures/providerInstance";
import { providerMapping } from "../../tests/fixtures/providerMapping";
import { track } from "../../tests/fixtures/track";
import { user } from "../../tests/fixtures/user";
import {
  canAddToPlaylist,
  canEditPlaylistContents,
  canEditPlaylistItems,
  canManagePlaylist,
  canReorderPlaylistItems,
  canSharePlaylist,
  getPlaylistSharingHintTranslationKey,
  isMusicAssistantPlaylist,
} from "./playlist_access";

const owner = user({ user_id: "owner" });
const member = user({ user_id: "member" });
const guest = user({ user_id: "guest", role: UserRole.GUEST });

const access = (overrides: Partial<PlaylistAccess> = {}): PlaylistAccess => ({
  owner: "owner",
  sharing: ProviderSharing.PRIVATE,
  shared_users: [],
  collaborative: false,
  ...overrides,
});

const sourcesOf = (...sources: Partial<ProviderInstance>[]) =>
  Object.fromEntries(
    sources.map(providerInstance).map((source) => [source.instance_id, source]),
  );

// the household's music sources, none of them owned by anyone
const sources = sourcesOf(
  { instance_id: "spotify--1" },
  { instance_id: "tidal--1" },
);

const maPlaylist = (overrides = {}) =>
  playlist({
    is_editable: true,
    provider_mappings: [providerMapping({ provider_domain: "builtin" })],
    ...overrides,
  });

const spotifyPlaylist = (overrides = {}) =>
  playlist({
    is_editable: true,
    provider_mappings: [
      providerMapping({
        provider_domain: "spotify",
        provider_instance: "spotify--1",
      }),
    ],
    ...overrides,
  });

const smartPlaylist = (overrides = {}) =>
  playlist({
    is_editable: true,
    is_dynamic: true,
    provider_mappings: [
      providerMapping({ provider_domain: SMART_PLAYLIST_PROVIDER_DOMAIN }),
    ],
    ...overrides,
  });

// a summary from a library listing leaves out the access key without a record
const summaryWithoutRecord = () => {
  const item = spotifyPlaylist();
  delete item.access;
  return item;
};

describe("getPlaylistSharingHintTranslationKey", () => {
  it.each(Object.values(ProviderSharing))(
    "explains sharing %s for a playlist with an owner",
    (sharing) => {
      expect(getPlaylistSharingHintTranslationKey(access({ sharing }))).toBe(
        `playlist_access.hints.${sharing}`,
      );
    },
  );

  it("explains that only the selected members can see a playlist without an owner", () => {
    expect(
      getPlaylistSharingHintTranslationKey(
        access({
          owner: null,
          sharing: ProviderSharing.SELECTED,
          shared_users: ["member"],
        }),
      ),
    ).toBe("playlist_access.hints.selected_no_owner");
  });

  it("explains that nobody can see a playlist without an owner shared with nobody selected", () => {
    expect(
      getPlaylistSharingHintTranslationKey(
        access({
          owner: null,
          sharing: ProviderSharing.SELECTED,
          shared_users: [],
        }),
      ),
    ).toBe("playlist_access.hints.nobody");
  });

  it.each([ProviderSharing.MEMBERS, ProviderSharing.EVERYONE])(
    "still explains sharing %s for a playlist without an owner",
    (sharing) => {
      expect(
        getPlaylistSharingHintTranslationKey(access({ owner: null, sharing })),
      ).toBe(`playlist_access.hints.${sharing}`);
    },
  );
});

describe("isMusicAssistantPlaylist", () => {
  it("is true for a playlist of the builtin provider", () => {
    expect(isMusicAssistantPlaylist(maPlaylist())).toBe(true);
  });

  it("is false for a playlist of a music source", () => {
    expect(isMusicAssistantPlaylist(spotifyPlaylist())).toBe(false);
  });

  it("is true for a smart playlist", () => {
    expect(isMusicAssistantPlaylist(smartPlaylist())).toBe(true);
  });
});

describe("canSharePlaylist", () => {
  it("lets a library manager share any Music Assistant playlist", () => {
    expect(canSharePlaylist(maPlaylist(), member, true)).toBe(true);
  });

  it("lets the owner share its own playlist", () => {
    const item = maPlaylist({ access: access() });

    expect(canSharePlaylist(item, owner, false)).toBe(true);
  });

  it("does not let another member share it", () => {
    const item = maPlaylist({ access: access() });

    expect(canSharePlaylist(item, member, false)).toBe(false);
  });

  it("does not share a playlist of a music source", () => {
    expect(canSharePlaylist(spotifyPlaylist(), member, true)).toBe(false);
  });

  it("lets the owner share its own smart playlist", () => {
    const item = smartPlaylist({ access: access() });

    expect(canSharePlaylist(item, owner, false)).toBe(true);
  });

  it("only shares the library playlist, which holds the access record", () => {
    const item = smartPlaylist({ provider: SMART_PLAYLIST_PROVIDER_DOMAIN });

    expect(canSharePlaylist(item, owner, true)).toBe(false);
  });

  it("does not let another member share a smart playlist", () => {
    const item = smartPlaylist({ access: access() });

    expect(canSharePlaylist(item, member, false)).toBe(false);
  });
});

describe("canManagePlaylist", () => {
  it("lets everyone manage a playlist without a record", () => {
    expect(canManagePlaylist(maPlaylist(), guest, false)).toBe(true);
  });

  it("lets the owner and a library manager manage a personal playlist", () => {
    const item = maPlaylist({ access: access() });

    expect(canManagePlaylist(item, owner, false)).toBe(true);
    expect(canManagePlaylist(item, member, true)).toBe(true);
  });

  it("does not let another member, or nobody, manage it", () => {
    const item = maPlaylist({
      access: access({ sharing: ProviderSharing.MEMBERS, collaborative: true }),
    });

    expect(canManagePlaylist(item, member, false)).toBe(false);
    expect(canManagePlaylist(item, undefined, false)).toBe(false);
  });

  it("lets everyone manage a playlist whose summary leaves out the record", () => {
    expect(canManagePlaylist(summaryWithoutRecord(), member, false)).toBe(true);
  });
});

describe("canEditPlaylistItems", () => {
  it("lets everyone edit a playlist without a record", () => {
    expect(canEditPlaylistItems(maPlaylist(), guest, false, sources)).toBe(
      true,
    );
  });

  it("lets everyone edit a playlist whose summary leaves out the record", () => {
    expect(
      canEditPlaylistItems(summaryWithoutRecord(), member, false, sources),
    ).toBe(true);
  });

  it("never edits a playlist that is not editable", () => {
    expect(
      canEditPlaylistItems(
        maPlaylist({ is_editable: false }),
        owner,
        true,
        sources,
      ),
    ).toBe(false);
  });

  it("denies a playlist with a record without a signed-in user", () => {
    expect(
      canEditPlaylistItems(
        maPlaylist({ access: access() }),
        undefined,
        false,
        sources,
      ),
    ).toBe(false);
  });

  it("lets the owner edit its own playlist", () => {
    expect(
      canEditPlaylistItems(
        maPlaylist({ access: access() }),
        owner,
        false,
        sources,
      ),
    ).toBe(true);
  });

  it("lets a library manager edit it", () => {
    expect(
      canEditPlaylistItems(
        maPlaylist({ access: access() }),
        member,
        true,
        sources,
      ),
    ).toBe(true);
  });

  it("lets a member it is shared with edit it while collaborative", () => {
    const item = maPlaylist({
      access: access({
        sharing: ProviderSharing.SELECTED,
        shared_users: ["member"],
        collaborative: true,
      }),
    });

    expect(canEditPlaylistItems(item, member, false, sources)).toBe(true);
    expect(
      canEditPlaylistItems(item, user({ user_id: "other" }), false, sources),
    ).toBe(false);
  });

  it("does not let a member it is shared with edit it otherwise", () => {
    const item = maPlaylist({
      access: access({
        sharing: ProviderSharing.SELECTED,
        shared_users: ["member"],
      }),
    });

    expect(canEditPlaylistItems(item, member, false, sources)).toBe(false);
  });

  describe("on a music source", () => {
    const sharedBy = (sourceOwner: string | null | undefined) =>
      sourcesOf({ instance_id: "spotify--1", owner: sourceOwner });

    it("lets the owner of the source edit it", () => {
      expect(
        canEditPlaylistItems(
          spotifyPlaylist(),
          owner,
          false,
          sharedBy("owner"),
        ),
      ).toBe(true);
    });

    it("does not let another user or a library manager edit it", () => {
      const theirs = sharedBy("owner");

      expect(
        canEditPlaylistItems(spotifyPlaylist(), member, false, theirs),
      ).toBe(false);
      expect(
        canEditPlaylistItems(spotifyPlaylist(), member, true, theirs),
      ).toBe(false);
    });

    it.each([null, undefined])(
      "lets everyone edit it while the owner of the source is %s",
      (sourceOwner) => {
        expect(
          canEditPlaylistItems(
            spotifyPlaylist(),
            member,
            false,
            sharedBy(sourceOwner),
          ),
        ).toBe(true);
      },
    );

    it("does not edit a playlist on a source the user can not see", () => {
      expect(canEditPlaylistItems(spotifyPlaylist(), member, true, {})).toBe(
        false,
      );
    });

    it("needs one source the user may write to", () => {
      const item = spotifyPlaylist({
        provider_mappings: [
          providerMapping({ provider_instance: "spotify--1" }),
          providerMapping({ provider_instance: "spotify--2" }),
        ],
      });
      const mine = { instance_id: "spotify--2", owner: "member" };
      const theirs = { instance_id: "spotify--1", owner: "owner" };

      expect(
        canEditPlaylistItems(item, member, false, sourcesOf(mine, theirs)),
      ).toBe(true);
      expect(canEditPlaylistItems(item, member, false, sourcesOf(theirs))).toBe(
        false,
      );
    });

    it("ignores an unavailable mapping", () => {
      const playlistWith = (unavailable: string) =>
        spotifyPlaylist({
          provider_mappings: ["spotify--1", "spotify--2"].map((instance) =>
            providerMapping({
              provider_instance: instance,
              available: instance !== unavailable,
            }),
          ),
        });
      const visible = sourcesOf(
        { instance_id: "spotify--1", owner: "member" },
        { instance_id: "spotify--2", owner: "owner" },
      );

      expect(
        canEditPlaylistItems(
          playlistWith("spotify--2"),
          member,
          false,
          visible,
        ),
      ).toBe(true);
      expect(
        canEditPlaylistItems(
          playlistWith("spotify--1"),
          member,
          false,
          visible,
        ),
      ).toBe(false);
    });

    it("passes over a source that only got a copy of the link", () => {
      const playlistHeldBy = (holder: string) =>
        spotifyPlaylist({
          provider_mappings: ["spotify--1", "spotify--2"].map((instance) =>
            providerMapping({
              provider_instance: instance,
              in_library: instance === holder,
            }),
          ),
        });
      const visible = sourcesOf(
        { instance_id: "spotify--1", owner: "member" },
        { instance_id: "spotify--2", owner: "owner" },
      );

      expect(
        canEditPlaylistItems(
          playlistHeldBy("spotify--1"),
          member,
          false,
          visible,
        ),
      ).toBe(true);
      expect(
        canEditPlaylistItems(
          playlistHeldBy("spotify--2"),
          member,
          false,
          visible,
        ),
      ).toBe(false);
    });

    it("leaves a Music Assistant playlist to its own record", () => {
      expect(canEditPlaylistItems(maPlaylist(), member, false, {})).toBe(true);
      expect(
        canEditPlaylistItems(
          maPlaylist({ access: access() }),
          member,
          true,
          {},
        ),
      ).toBe(true);
    });
  });
});

describe("canEditPlaylistContents", () => {
  it("lets a member a smart playlist is shared with change it only while collaborative", () => {
    const shared = access({ sharing: ProviderSharing.MEMBERS });
    const collaborative = access({
      sharing: ProviderSharing.MEMBERS,
      collaborative: true,
    });

    expect(
      canEditPlaylistContents(smartPlaylist({ access: shared }), member, false),
    ).toBe(false);
    expect(
      canEditPlaylistContents(
        smartPlaylist({ access: collaborative }),
        member,
        false,
      ),
    ).toBe(true);
  });

  it("does not depend on the playlist taking items", () => {
    expect(
      canEditPlaylistContents(maPlaylist({ is_editable: false }), owner, false),
    ).toBe(true);
  });
});

describe("canReorderPlaylistItems", () => {
  const movable = (instance: string) => instance === "tidal--1";
  const tidalPlaylist = (overrides = {}) =>
    playlist({
      is_editable: true,
      provider_mappings: [
        providerMapping({
          provider_domain: "tidal",
          provider_instance: "tidal--1",
        }),
      ],
      ...overrides,
    });

  it("lets an editor reorder a playlist on a provider that can move", () => {
    expect(
      canReorderPlaylistItems(tidalPlaylist(), owner, false, sources, movable),
    ).toBe(true);
  });

  it("does not reorder on a provider that cannot move", () => {
    expect(
      canReorderPlaylistItems(
        spotifyPlaylist(),
        owner,
        false,
        sources,
        movable,
      ),
    ).toBe(false);
  });

  it("does not reorder when any available mapping cannot move", () => {
    const item = tidalPlaylist({
      provider_mappings: [
        providerMapping({ provider_instance: "tidal--1" }),
        providerMapping({ provider_instance: "spotify--1" }),
      ],
    });

    expect(canReorderPlaylistItems(item, owner, false, sources, movable)).toBe(
      false,
    );
  });

  it("ignores an unavailable mapping", () => {
    const item = tidalPlaylist({
      provider_mappings: [
        providerMapping({ provider_instance: "tidal--1" }),
        providerMapping({ provider_instance: "spotify--1", available: false }),
      ],
    });

    expect(canReorderPlaylistItems(item, owner, false, sources, movable)).toBe(
      true,
    );
  });

  it("does not reorder a playlist the user may not edit", () => {
    expect(
      canReorderPlaylistItems(
        tidalPlaylist({ is_editable: false }),
        owner,
        true,
        sources,
        movable,
      ),
    ).toBe(false);
  });

  it("does not reorder on a source owned by somebody else", () => {
    const theirs = sourcesOf({ instance_id: "tidal--1", owner: "owner" });

    expect(
      canReorderPlaylistItems(tidalPlaylist(), owner, false, theirs, movable),
    ).toBe(true);
    expect(
      canReorderPlaylistItems(tidalPlaylist(), member, true, theirs, movable),
    ).toBe(false);
  });

  it("does not reorder a dynamic playlist", () => {
    expect(
      canReorderPlaylistItems(
        tidalPlaylist({ is_dynamic: true }),
        owner,
        false,
        sources,
        movable,
      ),
    ).toBe(false);
  });

  it("does not reorder a playlist outside the library", () => {
    expect(
      canReorderPlaylistItems(
        tidalPlaylist({ provider: "tidal--1" }),
        owner,
        false,
        sources,
        movable,
      ),
    ).toBe(false);
  });
});

describe("canAddToPlaylist", () => {
  it.each([
    MediaType.TRACK,
    MediaType.ALBUM,
    MediaType.RADIO,
    MediaType.PODCAST_EPISODE,
    MediaType.AUDIOBOOK,
  ])("takes a %s", (media_type) => {
    expect(canAddToPlaylist(track({ media_type }))).toBe(true);
  });

  it.each([MediaType.ARTIST, MediaType.PLAYLIST, MediaType.GENRE])(
    "does not take a %s",
    (media_type) => {
      expect(canAddToPlaylist(track({ media_type }))).toBe(false);
    },
  );
});
