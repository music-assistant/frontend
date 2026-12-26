import { describe, expect, it } from "vitest";
import {
  libraryPlaylistUri,
  parseLibraryPlaylistId,
} from "./library_playlist_uri";

describe("libraryPlaylistUri", () => {
  it("builds the library URI of a playlist id", () => {
    expect(libraryPlaylistUri(17)).toBe("library://playlist/17");
  });

  it("round-trips through parseLibraryPlaylistId", () => {
    expect(parseLibraryPlaylistId(libraryPlaylistUri(42))).toBe(42);
  });
});

describe("parseLibraryPlaylistId", () => {
  it("reads the id of a library playlist URI", () => {
    expect(parseLibraryPlaylistId("library://playlist/1")).toBe(1);
    expect(parseLibraryPlaylistId("library://playlist/12345")).toBe(12345);
  });

  it.each([
    ["another provider", "spotify://playlist/17"],
    ["another media type", "library://album/17"],
    ["a non-numeric id", "library://playlist/abc"],
    ["a partly numeric id", "library://playlist/17a"],
    ["a trailing slash", "library://playlist/17/"],
    ["no id", "library://playlist/"],
    ["an empty string", ""],
  ])("rejects a URI with %s", (_case, uri) => {
    expect(parseLibraryPlaylistId(uri)).toBeUndefined();
  });
});
