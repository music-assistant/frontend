import { type LoadDataParams } from "@/components/ItemsListing.vue";
import LibraryAlbums from "@/views/LibraryAlbums.vue";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getLibraryAlbums: vi.fn(),
    getLibraryAlbumsCount: vi.fn(),
    subscribe: vi.fn(() => () => {}),
  },
}));

vi.mock("@/plugins/api", () => ({ default: apiMock, api: apiMock }));
// the page as it hands its loading and count to the listing
vi.mock("@/components/ItemsListing.vue", () => ({
  default: {
    name: "ItemsListing",
    props: ["loadPagedData", "total"],
    template: "<div />",
  },
}));
vi.mock("@/composables/useLibrarySync", () => ({
  onLibrarySyncCompleted: () => () => {},
}));

const page = (
  offset: number,
  filters: Partial<LoadDataParams> = {},
): LoadDataParams => ({
  offset,
  limit: 50,
  sortBy: "name",
  search: "",
  ...filters,
});

function mountAlbums() {
  const view = shallowMount(LibraryAlbums, {
    global: { mocks: { $t: (key: string) => key } },
  });
  const listing = view.findComponent({ name: "ItemsListing" });
  const loadItems = listing.props("loadPagedData") as (
    params: LoadDataParams,
  ) => Promise<unknown>;
  return { listing, loadItems };
}

describe("LibraryAlbums", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    apiMock.getLibraryAlbums.mockResolvedValue([]);
    apiMock.getLibraryAlbumsCount.mockResolvedValue(40);
    apiMock.subscribe.mockReturnValue(() => {});
  });

  it("counts the whole library for the first page and keeps that count while scrolling", async () => {
    const { listing, loadItems } = mountAlbums();
    expect(listing.props("total")).toBeUndefined();

    await loadItems(page(0));
    await flushPromises();
    expect(listing.props("total")).toBe(40);

    await loadItems(page(50));
    expect(listing.props("total")).toBe(40);
    expect(apiMock.getLibraryAlbumsCount).toHaveBeenCalledOnce();
  });

  it("keeps a failed count unknown", async () => {
    apiMock.getLibraryAlbumsCount.mockRejectedValue(new Error("offline"));
    const { listing, loadItems } = mountAlbums();

    await loadItems(page(0));
    await flushPromises();

    expect(listing.props("total")).toBeUndefined();
  });
});
