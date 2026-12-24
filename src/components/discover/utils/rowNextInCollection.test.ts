import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  RecommendationFolderType,
  type RecommendationFolder,
} from "@/plugins/api/interfaces";

const { storeMock } = vi.hoisted(() => ({
  storeMock: {
    currentUser: null as { preferences?: Record<string, unknown> } | null,
  },
}));

vi.mock("@/plugins/store", () => ({ store: storeMock }));

import {
  rowIncludesNextInCollection,
  rowNextInCollectionKey,
} from "./rowNextInCollection";

const ROW_ID = "library://folder/in_progress";

const folder = (
  supports_include_next_in_collection?: boolean,
  type: RecommendationFolderType = RecommendationFolderType.DEFAULT,
): RecommendationFolder =>
  ({ supports_include_next_in_collection, type }) as RecommendationFolder;

describe("rowIncludesNextInCollection", () => {
  beforeEach(() => {
    storeMock.currentUser = { preferences: {} };
  });

  it("is off until the user turns it on", () => {
    expect(rowIncludesNextInCollection(folder(true), ROW_ID)).toBe(false);

    storeMock.currentUser!.preferences![rowNextInCollectionKey(ROW_ID)] = true;

    expect(rowIncludesNextInCollection(folder(true), ROW_ID)).toBe(true);
  });

  it.each([
    ["an older server", folder()],
    ["a row without support", folder(false)],
    ["a timeline row", folder(true, RecommendationFolderType.TIMELINE)],
  ])("ignores a saved choice on %s", (_name, row) => {
    storeMock.currentUser!.preferences![rowNextInCollectionKey(ROW_ID)] = true;

    expect(rowIncludesNextInCollection(row, ROW_ID)).toBe(false);
  });
});
