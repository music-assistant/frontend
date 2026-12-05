import { useTrackTableColumns } from "@/composables/useTrackTableColumns";
import { MediaType, type MediaItemType } from "@/plugins/api/interfaces";
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { track } from "../fixtures/track";

vi.mock("@vueuse/core", () => ({
  useElementSize: () => ({ width: ref(390) }),
  // a touch device
  useMediaQuery: () => ref(true),
}));
vi.mock("@/composables/userPreferences", () => ({
  useUserPreferences: () => ({
    getPreference: <T>(_key: string, fallback: T) => ref(fallback),
    setPreference: vi.fn(),
  }),
}));
// a tap plays tracks, and opens the details of everything else
vi.mock("@/composables/clickActions", () => ({
  clickPlaysItem: (item: MediaItemType) => item.media_type === MediaType.TRACK,
}));

const columnsFor = (rows: MediaItemType[]) =>
  useTrackTableColumns(undefined, rows).visibleColumns.value;

describe("the touch play column", () => {
  it("is left out when a tap plays every row", () => {
    expect(columnsFor([track(), track()])).not.toContain("play");
  });

  it("stays for a row that a tap does not play", () => {
    const radio = { ...track(), media_type: MediaType.RADIO } as MediaItemType;

    expect(columnsFor([track(), radio])).toContain("play");
  });
});
