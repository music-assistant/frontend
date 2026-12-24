import { describe, expect, it } from "vitest";

import {
  rowBrowsePath,
  rowBrowseRoute,
  rowTitleIsShared,
  rowViewAllRoute,
} from "./rowBrowse";

describe("rowBrowsePath", () => {
  it("addresses a row by its provider and item id", () => {
    expect(
      rowBrowsePath({
        provider: "recommendations",
        item_id: "recently_added_albums",
      }),
    ).toBe("discover://recommendations/recently_added_albums");
  });

  it("ends in the row's filters", () => {
    const row = { provider: "recs", item_id: "recently_added_albums" };
    expect(
      rowBrowsePath(row, { providers: ["a", "b"], hidePlayed: true }),
    ).toBe(
      "discover://recs/recently_added_albums?providers=a,b&hide_played=true",
    );
    expect(rowBrowsePath(row, { includeNextInCollection: true })).toBe(
      "discover://recs/recently_added_albums?include_next_in_collection=true",
    );
    // every source hidden
    expect(rowBrowsePath(row, { providers: [] })).toBe(
      "discover://recs/recently_added_albums?providers=",
    );
  });

  it("hides played items on its own, and adds nothing when they show", () => {
    const row = { provider: "recs", item_id: "latest_episodes" };
    expect(rowBrowsePath(row, { hidePlayed: true })).toBe(
      "discover://recs/latest_episodes?hide_played=true",
    );
    expect(rowBrowsePath(row, { hidePlayed: false })).toBe(
      "discover://recs/latest_episodes",
    );
  });

  it("escapes a provider id the filter could misread", () => {
    expect(
      rowBrowsePath(
        { provider: "recs", item_id: "row" },
        { providers: ["a&b", "c d"] },
      ),
    ).toBe("discover://recs/row?providers=a%26b,c%20d");
  });

  it("keeps slashes in the item id", () => {
    expect(
      rowBrowsePath({ provider: "ytmusic--abc", item_id: "mixes/for you" }),
    ).toBe("discover://ytmusic--abc/mixes/for you");
  });
});

describe("rowBrowseRoute", () => {
  it("opens the row on the Browse page", () => {
    expect(
      rowBrowseRoute({ provider: "deezer--xyz", item_id: "made_for_you" }),
    ).toEqual({
      name: "browse",
      query: { path: "discover://deezer--xyz/made_for_you" },
    });
  });
});

describe("rowTitleIsShared", () => {
  const trending = { uri: "tunein--a/trending", name: "Trending" };

  it("is true when another row has the same title", () => {
    expect(
      rowTitleIsShared(trending, [
        trending,
        { uri: "tunein--b/trending", name: "Trending" },
      ]),
    ).toBe(true);
  });

  it("is false when only the row itself has the title", () => {
    expect(
      rowTitleIsShared(trending, [
        trending,
        { uri: "library/recently_played", name: "Recently played" },
      ]),
    ).toBe(false);
  });
});

describe("rowViewAllRoute", () => {
  const row = { provider: "recs", item_id: "recently_added_albums" };
  const filters = { providers: ["a"] };

  it("opens the row with the filters it was fetched with", () => {
    expect(rowViewAllRoute(row, [{}], filters, false)).toEqual(
      rowBrowseRoute(row, filters),
    );
  });

  it("keeps the link while the row loads", () => {
    expect(rowViewAllRoute(row, undefined, filters, false)).toEqual(
      rowBrowseRoute(row, filters),
    );
  });

  it("has no link for a row that loaded empty, nor while editing", () => {
    expect(rowViewAllRoute(row, [], filters, false)).toBeUndefined();
    expect(rowViewAllRoute(row, [{}], filters, true)).toBeUndefined();
  });
});
