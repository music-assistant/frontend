import { describe, expect, it } from "vitest";

import { aliasTagsOfSource } from "@/helpers/genre_sources";
import type { GenreSource } from "@/plugins/api/interfaces";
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
