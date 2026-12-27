import { describe, expect, it } from "vitest";
import {
  DEFAULT_TRACK_COLUMNS,
  isHiddenAtWidth,
  offeredTrackColumns,
  OPTIONAL_TRACK_COLUMNS,
  trackTableGridTemplate,
  visibleTrackColumns,
} from "./trackTableColumns";

describe("visibleTrackColumns", () => {
  it("always shows title and the menu", () => {
    expect(visibleTrackColumns([], 2000)).toEqual([
      "title",
      "favorite",
      "duration",
      "menu",
    ]);
    expect(visibleTrackColumns(OPTIONAL_TRACK_COLUMNS, 320)).toEqual([
      "title",
      "menu",
    ]);
  });

  it("shows every column on a wide table, in order", () => {
    expect(visibleTrackColumns(OPTIONAL_TRACK_COLUMNS, 1400)).toEqual([
      "number",
      "title",
      "album",
      "year",
      "bpm",
      "key",
      "energy",
      "sources",
      "favorite",
      "favorite_date",
      "duration",
      "menu",
    ]);
  });

  it("starts with the favorite date switched off", () => {
    const columns = visibleTrackColumns(DEFAULT_TRACK_COLUMNS, 1400);
    expect(columns).not.toContain("favorite_date");
  });

  it("shows the favorite date once switched on and wide enough", () => {
    expect(visibleTrackColumns(["favorite_date"], 2000)).toContain(
      "favorite_date",
    );
    expect(visibleTrackColumns(["favorite_date"], 849)).not.toContain(
      "favorite_date",
    );
  });

  it("starts with BPM, key, energy and sources switched off", () => {
    const columns = visibleTrackColumns(DEFAULT_TRACK_COLUMNS, 1400);
    expect(columns).not.toContain("bpm");
    expect(columns).not.toContain("key");
    expect(columns).not.toContain("energy");
    expect(columns).not.toContain("sources");
    expect(columns).toContain("year");
  });

  it("drops columns by priority as the table narrows", () => {
    const at = (width: number) =>
      visibleTrackColumns(OPTIONAL_TRACK_COLUMNS, width);
    expect(at(900)).toContain("year");
    expect(at(899)).not.toContain("year");
    expect(at(899)).toEqual(expect.arrayContaining(["bpm", "key"]));
    expect(at(849)).not.toContain("bpm");
    expect(at(750)).toContain("sources");
    expect(at(749)).not.toContain("sources");
    expect(at(600)).toEqual(
      expect.arrayContaining([
        "number",
        "album",
        "favorite",
        "duration",
        "title",
      ]),
    );
    expect(at(599)).toEqual(["title", "duration", "menu"]);
    expect(at(480)).toEqual(["title", "duration", "menu"]);
    expect(at(479)).toEqual(["title", "menu"]);
  });

  it("adds a play column before the menu on touch devices", () => {
    expect(visibleTrackColumns([], 320, true)).toEqual([
      "title",
      "play",
      "menu",
    ]);
  });

  it("keeps a column the user switched off hidden, even with room", () => {
    const columns = visibleTrackColumns(["number", "year"], 1600);
    expect(columns).not.toContain("album");
    expect(columns).not.toContain("bpm");
    expect(columns).not.toContain("sources");
    expect(columns).toContain("year");
  });
});

describe("offeredTrackColumns", () => {
  it("offers every column on the expert experience", () => {
    expect(offeredTrackColumns(true)).toEqual(OPTIONAL_TRACK_COLUMNS);
  });

  it("leaves the sources out of the standard experience", () => {
    expect(offeredTrackColumns(false)).toEqual(
      OPTIONAL_TRACK_COLUMNS.filter((column) => column !== "sources"),
    );
  });
});

describe("isHiddenAtWidth", () => {
  it("never hides the columns that are always shown", () => {
    expect(isHiddenAtWidth("title", 0)).toBe(false);
    expect(isHiddenAtWidth("menu", 0)).toBe(false);
  });

  it("hides a column below its width", () => {
    expect(isHiddenAtWidth("year", 899)).toBe(true);
    expect(isHiddenAtWidth("year", 900)).toBe(false);
  });
});

describe("trackTableGridTemplate", () => {
  it("has one track per column", () => {
    expect(trackTableGridTemplate(["title", "duration", "menu"])).toBe(
      "minmax(0,4fr) 3.5rem 2.5rem",
    );
  });
});
