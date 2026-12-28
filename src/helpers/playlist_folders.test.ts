import { describe, expect, it } from "vitest";

import {
  UNFILED_FOLDER,
  folderFilterOptions,
  isFiledPlaylist,
} from "./playlist_folders";

describe("folderFilterOptions", () => {
  it("lists every folder with unfiled last", () => {
    expect(folderFilterOptions(["Trips", "Home"])).toEqual([
      { label: "Trips", value: "Trips" },
      { label: "Home", value: "Home" },
      { label: "Unfiled", value: UNFILED_FOLDER },
    ]);
  });

  it("still offers unfiled when no folder exists yet", () => {
    expect(folderFilterOptions([])).toEqual([
      { label: "Unfiled", value: UNFILED_FOLDER },
    ]);
  });
});

describe("isFiledPlaylist", () => {
  it("is true only for a playlist carrying a folder name", () => {
    expect(isFiledPlaylist({ folder: "Trips" })).toBe(true);
    expect(isFiledPlaylist({ folder: null })).toBe(false);
    expect(isFiledPlaylist({ folder: " " })).toBe(false);
    expect(isFiledPlaylist({})).toBe(false);
  });
});
