import { describe, expect, it } from "vitest";
import {
  bayOverview,
  canUnplug,
  cablePath,
  cableWidth,
  fanOutGenres,
  inGenreCount,
  isAliasTag,
  isGenreName,
  isRemovedTag,
  splitOverflow,
  tagColour,
} from "@/helpers/genre_patchbay";
import type { GenreTag, GenreTagGenre } from "@/plugins/api/interfaces";

const genre = (genre_id: number, name: string): GenreTagGenre => ({
  genre_id,
  name,
  translation_key: null,
  via: "alias",
});

const tag = (
  name: string,
  count: number,
  genres: GenreTagGenre[],
): GenreTag => ({
  tag: name,
  count,
  counts: { track: count, album: 0, artist: 0 },
  genres,
  status: "mapped",
  excluded: { track: 0, album: 0, artist: 0 },
});

describe("cableWidth", () => {
  it("grows with the count within 2.5 to 8.5 pixels", () => {
    expect(cableWidth(10, 1000)).toBeLessThan(cableWidth(500, 1000));
    expect(cableWidth(1, 1000)).toBe(2.5);
    expect(cableWidth(1000, 1000)).toBe(8.5);
  });

  it("keeps small counts thin even when one is the largest", () => {
    expect(cableWidth(2, 2)).toBeLessThan(3.5);
  });

  it("copes with a single tag", () => {
    expect(cableWidth(1, 1)).toBeGreaterThan(0);
  });
});

describe("cablePath", () => {
  it("runs from the first jack to the second", () => {
    expect(cablePath(0, 0, 100, 40)).toBe("M0,0 C50,0 50,40 100,40");
  });

  it("bends vertically for the rotated bay", () => {
    expect(cablePath(0, 0, 100, 40, true)).toBe("M0,0 C0,20 100,20 100,40");
  });
});

describe("canUnplug", () => {
  it("refuses only a tag that matches the genre by name", () => {
    const byName: GenreTagGenre = { ...genre(1, "rock"), via: "name" };
    expect(canUnplug(tag("Rock", 1, [byName]), 1)).toBe(false);
    expect(canUnplug(tag("Hard Rock", 1, [genre(1, "rock")]), 1)).toBe(true);
    // a name match on another genre does not count
    expect(canUnplug(tag("Rock", 1, [byName]), 2)).toBe(true);
  });
});

describe("isGenreName", () => {
  it("is true only when some genre matches the tag by name", () => {
    const byName: GenreTagGenre = { ...genre(2, "rock"), via: "name" };
    expect(isGenreName(tag("Rock", 1, [genre(1, "metal"), byName]))).toBe(true);
    expect(isGenreName(tag("Hard Rock", 1, [genre(1, "rock")]))).toBe(false);
  });
});

describe("fanOutGenres", () => {
  it("skips the own genre, sums counts and orders by barycentre", () => {
    const own = genre(1, "rock");
    const metal = genre(2, "metal");
    const blues = genre(3, "blues");
    const result = fanOutGenres(
      [
        tag("Hard Rock", 30, [own, metal]),
        tag("Rock", 20, [own]),
        tag("Delta", 10, [own, blues]),
        tag("Heavy", 5, [own, metal]),
      ],
      1,
    );
    expect(result.map((entry) => entry.genre.name)).toEqual(["metal", "blues"]);
    expect(result[0].count).toBe(35);
    expect(result[0].tagNames).toEqual(["Hard Rock", "Heavy"]);
  });
});

describe("isAliasTag", () => {
  it("trusts via over the name when the tag lists the genre", () => {
    const named = { ...genre(1, "Rock"), via: "name" as const };
    expect(isAliasTag(tag("Guitar Pop", 5, [named]), 1, "Rock")).toBe(false);
    expect(isAliasTag(tag("rock", 5, [genre(1, "Rock")]), 1, "Rock")).toBe(
      true,
    );
  });

  it("falls back to comparing names without an entry for the genre", () => {
    expect(isAliasTag(tag("Hip-Hop", 5, []), 1, "Hip Hop")).toBe(false);
    expect(isAliasTag(tag("Rap", 5, []), 1, "Hip Hop")).toBe(true);
  });
});

describe("bayOverview", () => {
  it("counts tags by name and by alias without summing items", () => {
    const named = { ...genre(1, "Rock"), via: "name" as const };
    const tags = [
      tag("Rock", 10, [named]),
      tag("Hard Rock", 4, [genre(1, "Rock")]),
      tag("Punk", 2, [genre(1, "Rock"), genre(2, "Punk")]),
    ];
    expect(bayOverview(tags, 1, "Rock")).toEqual({
      shown: 3,
      byName: 1,
      byAlias: 2,
    });
  });
});

describe("tagColour", () => {
  it("gives neighbouring rows different colours and repeats the palette", () => {
    expect(tagColour(0)).not.toBe(tagColour(1));
    expect(tagColour(9)).toBe(tagColour(0));
  });
});

describe("inGenreCount", () => {
  it("takes the excluded items off the count", () => {
    const excluded = { track: 2, album: 1, artist: 1 };

    expect(inGenreCount({ ...tag("Rap", 10, []), excluded })).toBe(6);
    expect(inGenreCount(tag("Rap", 10, []))).toBe(10);
  });
});

describe("isRemovedTag", () => {
  const excluded = { track: 0, album: 0, artist: 1 };

  it("needs every carrying item excluded", () => {
    expect(isRemovedTag({ ...tag("Rap", 1, []), excluded })).toBe(true);
    expect(isRemovedTag({ ...tag("Rap", 2, []), excluded })).toBe(false);
    expect(isRemovedTag(tag("Rap", 0, []))).toBe(false);
  });
});

describe("splitOverflow", () => {
  const tags = (length: number) =>
    Array.from({ length }, (_, i) => tag(`t${i}`, length - i, []));
  const names = (split: { visible: GenreTag[] }) =>
    split.visible.map((row) => row.tag);

  it("keeps the first ones and counts the rest, loaded or not", () => {
    const split = splitOverflow(tags(10), 3, null, 32);

    expect(names(split)).toEqual(["t0", "t1", "t2"]);
    expect(split.hidden).toBe(29);
  });

  it("never folds away a single one", () => {
    expect(splitOverflow(tags(4), 3, null).hidden).toBe(0);
    expect(names(splitOverflow(tags(4), 3, null))).toHaveLength(4);
    expect(splitOverflow(tags(5), 3, null).hidden).toBe(2);
  });

  it("puts the pinned one right after the first ones", () => {
    const split = splitOverflow(tags(10), 3, "t7");

    expect(names(split)).toEqual(["t0", "t1", "t2", "t7"]);
    expect(split.hidden).toBe(6);
  });

  it("changes nothing for a pinned one that already shows", () => {
    expect(splitOverflow(tags(10), 3, "t1").hidden).toBe(7);
  });

  it("shows all when pinning would leave a single one", () => {
    const split = splitOverflow(tags(5), 3, "t4");

    expect(split.hidden).toBe(0);
    expect(names(split)).toHaveLength(5);
  });
});
