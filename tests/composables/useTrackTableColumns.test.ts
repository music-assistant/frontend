import type { OptionalTrackColumn } from "@/components/track-table/trackTableColumns";
import { useTrackTableColumns } from "@/composables/useTrackTableColumns";
import { MediaType, type MediaItemType } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { track } from "../fixtures/track";

const PHONE_WIDTH = 390;

// set before each test
const state = vi.hoisted(() => ({
  width: 0,
  expert: false,
  // the columns the user saved, undefined for the default
  saved: undefined as OptionalTrackColumn[] | undefined,
}));

vi.mock("@vueuse/core", () => ({
  useElementSize: () => ({ width: ref(state.width) }),
  // a touch device
  useMediaQuery: () => ref(true),
}));
vi.mock("@/composables/userPreferences", () => ({
  useUserPreferences: () => ({
    getPreference: <T>(_key: string, fallback: T) =>
      ref(state.saved ?? fallback),
    setPreference: vi.fn(),
  }),
}));
vi.mock("@/helpers/expert_mode", () => ({
  expertMode: () => state.expert,
}));

// a tap plays tracks, and opens the details of everything else
vi.mock("@/composables/clickActions", () => ({
  clickPlaysItem: (item: MediaItemType) => item.media_type === MediaType.TRACK,
}));

beforeEach(() => {
  state.width = PHONE_WIDTH;
  state.expert = false;
  state.saved = undefined;
});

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

describe("the sources column", () => {
  const WIDE = 1400;

  it("is offered and shown on the expert experience only", () => {
    state.width = WIDE;
    state.saved = ["album", "sources"];

    state.expert = true;
    const expert = useTrackTableColumns(undefined, []);
    expect(expert.offeredColumns.value).toContain("sources");
    expect(expert.visibleColumns.value).toContain("sources");

    state.expert = false;
    const standard = useTrackTableColumns(undefined, []);
    expect(standard.offeredColumns.value).not.toContain("sources");
    expect(standard.visibleColumns.value).not.toContain("sources");
    // still saved, for when the user returns to the expert experience
    expect(standard.enabledColumns.value).toContain("sources");
  });
});
