import { findPlaylistsByName } from "@/helpers/playlist_name";
import { describe, expect, it } from "vitest";
import { playlist } from "../../tests/fixtures/playlist";

const named = (...names: string[]) =>
  names.map((name, index) => playlist({ item_id: String(index), name }));

const foundNames = (names: string[], wanted: string) =>
  findPlaylistsByName(named(...names), wanted).map((item) => item.name);

describe("findPlaylistsByName", () => {
  it("ignores case and surrounding spaces", () => {
    expect(foundNames(["Morning", "Evening"], " mORNING ")).toEqual([
      "Morning",
    ]);
  });

  it("does not match a part of a name", () => {
    expect(foundNames(["Morning run", "Good morning"], "Morning")).toEqual([]);
  });

  it("returns every playlist that shares the name", () => {
    expect(foundNames(["Morning", "morning"], "Morning")).toHaveLength(2);
  });

  it("matches accents however they are encoded", () => {
    expect(foundNames(["Caffe\u0300"], "caff\u00e8")).toHaveLength(1);
  });
});
