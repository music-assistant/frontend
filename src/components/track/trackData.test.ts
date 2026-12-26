import { TRACK_ROWS } from "@/components/track/trackRows";
import { loadTrackPlaylists } from "@/components/track/trackData";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { track as makeTrack } from "../../../tests/fixtures/track";
import { playlist as makePlaylist } from "../../../tests/fixtures/playlist";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getTrackPlaylists: vi.fn(),
    getItemByUri: vi.fn(),
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock }));

describe("loadTrackPlaylists", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the playlists of a library track", async () => {
    const playlist = makePlaylist();
    const libraryTrack = makeTrack({ item_id: "42", provider: "library" });
    apiMock.getTrackPlaylists.mockResolvedValue([playlist]);
    await expect(loadTrackPlaylists(libraryTrack)).resolves.toEqual([playlist]);
    expect(apiMock.getTrackPlaylists).toHaveBeenCalledWith("42");
  });

  it("resolves a provider track to its library item first", async () => {
    const playlist = makePlaylist();
    apiMock.getItemByUri.mockResolvedValue(
      makeTrack({ item_id: "42", provider: "library" }),
    );
    apiMock.getTrackPlaylists.mockResolvedValue([playlist]);
    await expect(
      loadTrackPlaylists(makeTrack({ provider: "spotify--1", item_id: "sp1" })),
    ).resolves.toEqual([playlist]);
    expect(apiMock.getItemByUri).toHaveBeenCalled();
    expect(apiMock.getTrackPlaylists).toHaveBeenCalledWith("42");
  });

  it("returns empty when the track has no library item", async () => {
    apiMock.getItemByUri.mockRejectedValue(new Error("not in library"));
    await expect(
      loadTrackPlaylists(makeTrack({ provider: "spotify--1", item_id: "sp1" })),
    ).resolves.toEqual([]);
    expect(apiMock.getTrackPlaylists).not.toHaveBeenCalled();
  });
});

describe("track rows", () => {
  it("registers the in_playlists row", () => {
    expect(TRACK_ROWS.map((row) => row.id)).toContain("in_playlists");
  });
});
