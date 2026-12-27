import { favoriteDateLabel, formatFavoriteDate } from "@/helpers/favoriteDate";
import { describe, expect, it } from "vitest";
import { track as makeTrack } from "../../tests/fixtures/track";

const LIKED_AT = "2026-11-27T20:10:55+00:00";

describe("formatFavoriteDate", () => {
  it("formats an ISO timestamp as a short local date", () => {
    expect(formatFavoriteDate(LIKED_AT, "en-GB")).toBe("27 Nov 2026");
  });

  it("returns undefined for missing or unparseable input", () => {
    expect(formatFavoriteDate(undefined)).toBeUndefined();
    expect(formatFavoriteDate(null)).toBeUndefined();
    expect(formatFavoriteDate("not-a-date")).toBeUndefined();
  });
});

describe("favoriteDateLabel", () => {
  it("labels the date of a liked item", () => {
    const item = makeTrack({ favorite: true, date_favorited: LIKED_AT });
    expect(favoriteDateLabel(item, "en-GB")).toBe("27 Nov 2026");
  });

  it("is undefined when the item is not liked", () => {
    expect(
      favoriteDateLabel(
        makeTrack({ favorite: false, date_favorited: LIKED_AT }),
        "en-GB",
      ),
    ).toBeUndefined();
    expect(
      favoriteDateLabel(
        makeTrack({ favorite: null, date_favorited: LIKED_AT }),
        "en-GB",
      ),
    ).toBeUndefined();
  });

  it("is undefined when a liked item carries no date", () => {
    const item = makeTrack({ favorite: true });
    delete (item as { date_favorited?: string | null }).date_favorited;
    expect(favoriteDateLabel(item, "en-GB")).toBeUndefined();
  });
});
