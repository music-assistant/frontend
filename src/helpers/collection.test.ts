import { CollectionType } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { collection } from "../../tests/fixtures/collection";
import { playlist } from "../../tests/fixtures/playlist";
import { collectionLabelKey, flattenCollection } from "./collection";

describe("flattenCollection", () => {
  it("lists the items of the subfolders in their place", () => {
    const [first, second, third] = ["1", "2", "3"].map((item_id) =>
      playlist({ item_id }),
    );
    const subfolder = collection({ items: [first, second] });

    expect(
      flattenCollection(collection({ items: [subfolder, third] })),
    ).toEqual([first, second, third]);
  });
});

describe("collectionLabelKey", () => {
  it.each([
    [CollectionType.SERIES, "series"],
    [CollectionType.FOLDER, "folder"],
    [CollectionType.COLLECTION, "collection"],
    [CollectionType.UNKNOWN, "collection"],
  ])("calls the type %s a %s", (collection_type, key) => {
    expect(collectionLabelKey(collection({ collection_type }))).toBe(key);
  });
});
