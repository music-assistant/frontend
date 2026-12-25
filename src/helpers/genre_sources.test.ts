import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values?: unknown) =>
    values ? `${key} ${JSON.stringify(values)}` : key,
}));

import {
  aliasTagsOfSource,
  findGenreSource,
  formatMediaCounts,
  genreSourceText,
  isRenamedTag,
} from "@/helpers/genre_sources";
import { MediaType, type GenreSource } from "@/plugins/api/interfaces";
import { genre } from "../../tests/fixtures/genre";

describe("aliasTagsOfSource", () => {
  const source: GenreSource = {
    genre_id: 7,
    tags: ["Classical", "alternative"],
    is_manual: false,
    is_derived: false,
  };

  it("leaves out the tag that is the genre's own name, ignoring case", () => {
    expect(
      aliasTagsOfSource(source, genre({ item_id: "7", name: "classical" })),
    ).toEqual(["alternative"]);
  });

  it("has no alias tags without a source", () => {
    expect(aliasTagsOfSource(undefined, genre({ name: "Rock" }))).toEqual([]);
  });
});

const source = (overrides: Partial<GenreSource> = {}): GenreSource => ({
  genre_id: 7,
  tags: [],
  is_manual: false,
  is_derived: false,
  ...overrides,
});

describe("isRenamedTag", () => {
  it("ignores case and punctuation", () => {
    expect(isRenamedTag("Hip-Hop", "hip hop")).toBe(false);
    expect(isRenamedTag("Rap", "Hip Hop")).toBe(true);
  });
});

describe("findGenreSource", () => {
  it("matches the numeric genre id against the item id", () => {
    const sources = [source({ genre_id: 3 }), source()];

    expect(findGenreSource(sources, genre({ item_id: "7" }))).toBe(sources[1]);
    expect(findGenreSource(sources, genre({ item_id: "9" }))).toBeUndefined();
  });
});

describe("genreSourceText", () => {
  it("is empty when the source is unknown", () => {
    expect(genreSourceText(undefined, MediaType.TRACK)).toBe("");
  });

  it("joins the tags, manual and derived reasons", () => {
    const text = genreSourceText(
      source({ tags: ["Rap"], is_manual: true, is_derived: true }),
      MediaType.TRACK,
    );

    expect(text.split(" · ")).toEqual([
      'genre_manage.source_tags {"tags":"Rap","count":1}',
      "genre_manage.source_manual",
      "genre_manage.source_from_album",
    ]);
  });

  it.each([
    [MediaType.ALBUM, "genre_manage.source_from_tracks"],
    [MediaType.ARTIST, "genre_manage.source_from_items"],
  ])("names where a %s derived it from", (mediaType, key) => {
    expect(genreSourceText(source({ is_derived: true }), mediaType)).toBe(key);
  });
});

describe("formatMediaCounts", () => {
  it("lists only the non-zero counts", () => {
    expect(formatMediaCounts({ track: 2, album: 0, artist: 1 })).toBe(
      'n_tracks {"count":2}, genre_manage.n_artists {"count":1}',
    );
    expect(formatMediaCounts({ track: 0, album: 0, artist: 0 })).toBe("");
  });
});
