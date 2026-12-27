import { type LoadDataParams } from "@/components/ItemsListing.vue";
import LibraryAlbums from "@/views/LibraryAlbums.vue";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getLibraryAlbums: vi.fn().mockResolvedValue([]),
    getLibraryAlbumsCount: vi.fn(),
    subscribe: vi.fn(() => () => {}),
  },
}));

vi.mock("@/plugins/api", () => ({ default: apiMock, api: apiMock }));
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

it("loads albums without waiting for the total and reuses it while scrolling", async () => {
  const count = Promise.withResolvers<number>();
  apiMock.getLibraryAlbumsCount.mockReturnValue(count.promise);
  const view = shallowMount(LibraryAlbums, {
    global: { mocks: { $t: (key: string) => key } },
  });
  const listing = view.findComponent({ name: "ItemsListing" });
  const loadItems = listing.props("loadPagedData") as (
    params: LoadDataParams,
  ) => Promise<unknown>;
  const page: LoadDataParams = {
    offset: 0,
    limit: 50,
    sortBy: "name",
    search: "",
  };
  await loadItems(page);
  expect(listing.props("total")).toBeUndefined();
  count.resolve(80);
  await flushPromises();
  await loadItems({ ...page, offset: 50 });
  expect(listing.props("total")).toBe(80);
  expect(apiMock.getLibraryAlbumsCount).toHaveBeenCalledOnce();
  view.unmount();
});
