import { describe, expect, it, vi } from "vitest";

const { emit } = vi.hoisted(() => ({ emit: vi.fn() }));
vi.mock("@/plugins/eventbus", () => ({ eventbus: { emit } }));

import { removeGenreMenuItem } from "@/helpers/genre_menu_items";
import { album } from "../../tests/fixtures/album";
import { playlist } from "../../tests/fixtures/playlist";
import { track } from "../../tests/fixtures/track";

const libraryTrack = track({ provider: "library" });

describe("removeGenreMenuItem", () => {
  it("offers nothing without library management", () => {
    expect(removeGenreMenuItem([libraryTrack], false)).toBeUndefined();
  });

  it("offers nothing when any item is outside the library or has no genres to change", () => {
    const providerAlbum = album({ provider: "spotify" });
    const libraryPlaylist = playlist({ provider: "library" });

    expect(
      removeGenreMenuItem([libraryTrack, providerAlbum], true),
    ).toBeUndefined();
    expect(removeGenreMenuItem([libraryPlaylist], true)).toBeUndefined();
  });

  it("opens the dialog for the items and clears the selection", () => {
    removeGenreMenuItem([libraryTrack], true)?.action?.();

    expect(emit.mock.calls).toEqual([
      ["removeGenreDialog", { items: [libraryTrack] }],
      ["clearSelection"],
    ]);
  });
});
