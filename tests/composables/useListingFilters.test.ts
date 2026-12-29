import type { LoadDataParams } from "@/composables/useItemsListing";
import {
  useListingFilters,
  type ListingFilterActions,
} from "@/composables/useListingFilters";
import type { ListingMultiFilter } from "@/helpers/listing_filters";
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

const actions: ListingFilterActions = {
  toggleFavorites: vi.fn(),
  toggleAlbumArtists: vi.fn(),
  toggleLibraryOnly: vi.fn(),
  toggleHideFullyPlayed: vi.fn(),
  toggleCollapseCollections: vi.fn(),
  setHideEmpty: vi.fn(),
  toggleGenre: vi.fn(),
  setGenres: vi.fn(),
  toggleAlbumType: vi.fn(),
  setAlbumTypes: vi.fn(),
  toggleProvider: vi.fn(),
  setFolder: vi.fn(),
};

function genreFilter(
  genreIds: LoadDataParams["genreIds"],
  genreOptions: { label: string; value: number }[],
) {
  const filters = useListingFilters(
    { showGenreFilter: true },
    {
      params: ref<LoadDataParams>({
        offset: 0,
        limit: 50,
        sortBy: "name",
        search: "",
        genreIds,
      }),
      genreOptions: ref(genreOptions),
      providerOptions: ref([]),
    },
    actions,
  );
  return filters.value.find((filter) => filter.id === "genre") as
    ListingMultiFilter | undefined;
}

describe("useListingFilters", () => {
  it("offers the genre filter once there are genres to pick", () => {
    expect(genreFilter(undefined, [])).toBeUndefined();
    expect(genreFilter(undefined, [{ label: "Jazz", value: 3 }])).toBeDefined();
  });

  it("keeps a genre picked by a link while the genres have not loaded", () => {
    const filter = genreFilter([7], []);

    expect(filter?.selected).toEqual(["7"]);
    expect(filter?.options).toEqual([{ label: "7", value: "7" }]);
  });

  it("offers the folder filter once there are folders to pick", () => {
    const make = (
      folder: string | undefined,
      folderOptions: { label: string; value: string }[],
    ) =>
      useListingFilters(
        { showFolderFilter: true },
        {
          params: ref<LoadDataParams>({
            offset: 0,
            limit: 50,
            sortBy: "name",
            search: "",
            folder,
          }),
          genreOptions: ref([]),
          folderOptions: ref(folderOptions),
          providerOptions: ref([]),
        },
        actions,
      ).value.find((filter) => filter.id === "folder");

    // nothing filed anywhere yet: no filter offered
    expect(make(undefined, [])).toBeUndefined();
    // a folder exists: offered, with Any folder as the unfiltered choice
    const offered = make(undefined, [
      { label: "Dandelion", value: "Dandelion" },
    ]);
    expect(offered?.kind).toBe("choice");
    if (offered?.kind === "choice") {
      expect(offered.options.map((o) => o.value)).toEqual(["", "Dandelion"]);
      expect(offered.selected).toBe("");
      // picking a folder narrows through the action; Any folder clears it
      offered.select("Dandelion");
      expect(actions.setFolder).toHaveBeenCalledWith("Dandelion");
      offered.select("");
      expect(actions.setFolder).toHaveBeenCalledWith(undefined);
    }
    // a folder carried in by a link stays on show while options are loading
    const carried = make("Dandelion", []);
    expect(carried?.kind).toBe("choice");
    if (carried?.kind === "choice") {
      expect(carried.selected).toBe("Dandelion");
      expect(carried.options.map((o) => o.value)).toContain("Dandelion");
    }
  });

  it("names a picked genre once the genres are there", () => {
    const filter = genreFilter(3, [
      { label: "Jazz", value: 3 },
      { label: "Rock", value: 4 },
    ]);

    expect(filter?.selected).toEqual(["3"]);
    expect(filter?.options.map((option) => option.label)).toEqual([
      "Jazz",
      "Rock",
    ]);
  });
});
