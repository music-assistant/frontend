import {
  useItemsListing,
  type LoadDataParams,
  type LoadPagedDataFn,
  type ToolBarTab,
} from "@/composables/useItemsListing";
import {
  ListingType,
  SortDirection,
  SortField,
  type SortOptionInfo,
  type Track,
} from "@/plugins/api/interfaces";
import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import { track } from "../fixtures/track";

const scopes: EffectScope[] = [];

function setupItemsListing(
  options: {
    limit?: number;
    loadPagedData?: LoadPagedDataFn;
    sortListing?: ListingType;
    toolBarTabs?: ToolBarTab[];
  },
  getActiveTab: () => ToolBarTab | undefined = () => undefined,
) {
  const scope = effectScope();
  scopes.push(scope);
  const listing = scope.run(() =>
    useItemsListing({ limit: 50, ...options }, getActiveTab),
  )!;
  return { scope, ...listing };
}

const sortOption = (
  field: SortField,
  direction: SortDirection | null,
  supportsDirection = true,
): SortOptionInfo => ({
  field,
  supports_direction: supportsDirection,
  default_direction: direction,
  label_key: field,
});

const tracks = (count: number, prefix = "t") =>
  Array.from({ length: count }, (_, index) =>
    track({ item_id: `${prefix}${index}` }),
  );

const ids = (items: { item_id: string }[]) => items.map((item) => item.item_id);

describe("useItemsListing", () => {
  afterEach(() => {
    scopes.splice(0).forEach((scope) => scope.stop());
    vi.restoreAllMocks();
  });

  it("shows random options offered for paged library listings", () => {
    const listing = setupItemsListing({
      sortListing: ListingType.LIBRARY_TRACKS,
      loadPagedData: async () => [],
    });
    listing.serverSortOptions.value = [
      sortOption(SortField.SORT_NAME, SortDirection.ASC),
      sortOption(SortField.RANDOM, null, false),
      sortOption(SortField.RANDOM_PLAY_COUNT, null, false),
    ];

    expect(listing.sortOptions.value.map((option) => option.field)).toEqual([
      SortField.SORT_NAME,
      SortField.RANDOM,
      SortField.RANDOM_PLAY_COUNT,
    ]);
  });

  it("keeps a random seed across pages and changes it for a new listing", async () => {
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = setupItemsListing({ limit: 1, loadPagedData });
    listing.serverSortOptions.value = [
      sortOption(SortField.RANDOM, null, false),
    ];
    listing.params.value.sortBy = SortField.RANDOM;
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0.25)
      .mockReturnValueOnce(0.75);

    await listing.loadData(true);
    const firstSeed = Math.floor(0.25 * Number.MAX_SAFE_INTEGER);
    expect(loadPagedData).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ randomSeed: firstSeed }),
    );

    await listing.loadNextPage();
    expect(loadPagedData).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ randomSeed: firstSeed, offset: 1 }),
    );

    await listing.loadData(true, false, true);
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        randomSeed: Math.floor(0.75 * Number.MAX_SAFE_INTEGER),
      }),
    );
  });

  it("sends typed sort parameters and appends the next page", async () => {
    const loadPagedData = vi
      .fn()
      .mockResolvedValueOnce([track({ item_id: "track-1" })])
      .mockResolvedValueOnce([track({ item_id: "track-2" })]);
    const listing = setupItemsListing({ limit: 1, loadPagedData });
    listing.serverSortOptions.value = [
      sortOption(SortField.TIMESTAMP_ADDED, SortDirection.DESC),
    ];
    listing.params.value.sortBy = "timestamp_added:desc";

    await listing.loadData(true);

    expect(loadPagedData).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        offset: 0,
        limit: 1,
        sortField: SortField.TIMESTAMP_ADDED,
        sortDirection: SortDirection.DESC,
      }),
    );

    await listing.loadNextPage();

    expect(loadPagedData).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ offset: 1 }),
    );
    expect(listing.pagedItems.value.map((item) => item.item_id)).toEqual([
      "track-1",
      "track-2",
    ]);
  });

  it("retries a failed sort from the start and replaces the displayed rows", async () => {
    const items = [track({ item_id: "track-1" })];
    const nextItems = [track({ item_id: "track-2" })];
    const sortedItems = [track({ item_id: "duration-first" })];
    const loadPagedData = vi
      .fn()
      .mockResolvedValueOnce([...items])
      .mockResolvedValueOnce(nextItems)
      .mockRejectedValueOnce(new Error("sort failed"))
      .mockResolvedValueOnce(sortedItems);
    const listing = setupItemsListing({ limit: 1, loadPagedData });
    listing.serverSortOptions.value = [
      sortOption(SortField.NAME, SortDirection.ASC),
      sortOption(SortField.DURATION, SortDirection.DESC),
    ];
    listing.params.value.sortBy = "name:asc";
    await listing.loadData(true);
    await listing.loadNextPage();

    listing.params.value.sortBy = "duration:desc";
    await listing.loadData(true, false, true);

    expect(listing.loadError.value).toBe(true);
    expect(listing.pagedItems.value).toEqual([...items, ...nextItems]);
    expect(listing.displayedSort.value).toEqual({
      sortField: SortField.NAME,
      sortDirection: SortDirection.ASC,
    });

    await listing.retryLoad();

    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        offset: 0,
        sortField: SortField.DURATION,
        sortDirection: SortDirection.DESC,
      }),
    );
    expect(listing.pagedItems.value).toEqual(sortedItems);
    expect(listing.loadError.value).toBe(false);
    expect(listing.displayedSort.value).toEqual({
      sortField: SortField.DURATION,
      sortDirection: SortDirection.DESC,
    });
  });

  it("keeps request parameters stable when filters change while loading", async () => {
    let resolveFirstPage!: (items: Track[]) => void;
    const firstPage = new Promise<Track[]>((resolve) => {
      resolveFirstPage = resolve;
    });
    const completedRequests: LoadDataParams[] = [];
    const loadPagedData = vi
      .fn<LoadPagedDataFn>()
      .mockImplementationOnce(async (params) => {
        const items = await firstPage;
        completedRequests.push({ ...params });
        return items;
      })
      .mockRejectedValueOnce(new Error("reload failed"));
    const listing = setupItemsListing({ loadPagedData });
    listing.params.value.favoritesOnly = true;
    listing.params.value.search = "liked";
    const initialLoad = listing.loadData(true);

    listing.params.value.favoritesOnly = false;
    listing.params.value.search = "all";
    await listing.loadData(false, false, true);
    resolveFirstPage([track()]);
    await initialLoad;

    expect(completedRequests[0]).toMatchObject({
      favoritesOnly: true,
      search: "liked",
      offset: 0,
    });
    expect(loadPagedData).toHaveBeenLastCalledWith(
      expect.objectContaining({
        favoritesOnly: false,
        search: "all",
        offset: 0,
      }),
    );
    expect(listing.loadError.value).toBe(true);
  });

  it("sends no direction for a sort option without one", async () => {
    const loadPagedData = vi.fn().mockResolvedValue([]);
    const listing = setupItemsListing({ loadPagedData });
    listing.serverSortOptions.value = [
      sortOption(SortField.ORIGINAL, null, false),
    ];
    listing.params.value.sortBy = "original";

    await listing.loadData(true);

    expect(loadPagedData).toHaveBeenCalledWith(
      expect.objectContaining({
        sortField: SortField.ORIGINAL,
        sortDirection: undefined,
      }),
    );
  });

  it("coalesces same-tab sort changes into a reload with the latest selection", async () => {
    let resolveFirstPage!: (items: Track[]) => void;
    const firstPage = new Promise<Track[]>((resolve) => {
      resolveFirstPage = resolve;
    });
    const requests: LoadDataParams[] = [];
    const loadPagedData = vi.fn((params: LoadDataParams) => {
      requests.push({ ...params });
      return requests.length === 1
        ? firstPage
        : Promise.resolve([track({ item_id: "latest-order" })]);
    });
    const listing = setupItemsListing({ loadPagedData });
    listing.serverSortOptions.value = [
      sortOption(SortField.NAME, SortDirection.ASC),
      sortOption(SortField.PLAY_COUNT, SortDirection.DESC),
    ];
    const initialLoad = listing.loadData(true);

    listing.params.value.sortBy = "play_count:desc";
    await listing.loadData(false, false, true);
    listing.params.value.sortBy = "play_count:asc";
    await listing.loadData(false, false, true);
    expect(loadPagedData).toHaveBeenCalledTimes(1);

    resolveFirstPage([track({ item_id: "old-order" })]);
    await initialLoad;

    expect(loadPagedData).toHaveBeenCalledTimes(2);
    expect(requests[0].sortField).toBe(SortField.NAME);
    expect(requests[1]).toEqual(
      expect.objectContaining({
        offset: 0,
        sortField: SortField.PLAY_COUNT,
        sortDirection: SortDirection.ASC,
      }),
    );
    expect(listing.pagedItems.value.map((item) => item.item_id)).toEqual([
      "latest-order",
    ]);
  });

  it("does not process a queued sort reload after its scope is disposed", async () => {
    let resolveFirstPage!: (items: Track[]) => void;
    const loadPagedData = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Track[]>((resolve) => {
            resolveFirstPage = resolve;
          }),
      )
      .mockResolvedValueOnce([]);
    const listing = setupItemsListing({ loadPagedData });
    const initialLoad = listing.loadData(true);

    listing.params.value.sortBy = "duration";
    await listing.loadData(false, false, true);
    expect(loadPagedData).toHaveBeenCalledTimes(1);

    listing.scope.stop();
    resolveFirstPage([track({ item_id: "track-1" })]);
    await initialLoad;

    expect(loadPagedData).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      name: "loads the tab switched to",
      switchedTo: ["authors"],
      loadedTabs: ["books", "authors"],
    },
    {
      name: "does not reload when switched back to the loading tab",
      switchedTo: ["authors", "books"],
      loadedTabs: ["books"],
    },
  ])("$name during a load", async ({ switchedTo, loadedTabs }) => {
    let resolveFirstPage!: (items: Track[]) => void;
    const loadedTabIds: string[] = [];
    const makeTab = (id: string): ToolBarTab => ({
      id,
      label: id,
      loadPagedData: () => {
        loadedTabIds.push(id);
        return loadedTabIds.length === 1
          ? new Promise<Track[]>((resolve) => {
              resolveFirstPage = resolve;
            })
          : Promise.resolve([]);
      },
    });
    const toolBarTabs = [makeTab("books"), makeTab("authors")];
    let activeTab = toolBarTabs[0];
    const listing = setupItemsListing({ toolBarTabs }, () => activeTab);
    const initialLoad = listing.loadData(true);

    for (const tabId of switchedTo) {
      activeTab = toolBarTabs.find((tab) => tab.id === tabId)!;
      await listing.loadData(true);
    }
    resolveFirstPage([]);
    await initialLoad;

    expect(loadedTabIds).toEqual(loadedTabs);
  });

  it("waits for a page that is loading before it loads the rest", async () => {
    const loadPagedData = vi
      .fn<LoadPagedDataFn>()
      // the page comes in from a timer, as a loop that never yields blocks those
      .mockImplementationOnce(
        () => new Promise((resolve) => setTimeout(() => resolve(tracks(1)))),
      )
      .mockResolvedValueOnce(tracks(1, "page2-"))
      .mockResolvedValue(tracks(12, "last-"));
    const tab = { id: "all", label: "all", loadPagedData };
    let reads = 0;
    const listing = setupItemsListing({ limit: 1, toolBarTabs: [tab] }, () => {
      // cuts such a loop short, so it fails instead of hanging the test run
      if (++reads > 20) throw new Error("loadAllItems does not wait");
      return tab;
    });
    void listing.loadData();

    await listing.loadAllItems();

    expect(loadPagedData.mock.calls.map(([params]) => params.offset)).toEqual([
      0, 1, 2,
    ]);
    expect(listing.pagedItems.value).toHaveLength(14);
  });

  it("stops loading additional pages after its scope is disposed", async () => {
    let resolveFirstPage!: (items: Track[]) => void;
    const loadPagedData = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<Track[]>((resolve) => {
          resolveFirstPage = resolve;
        }),
      )
      .mockResolvedValue([]);
    const listing = setupItemsListing({ limit: 1, loadPagedData });
    const loadAll = listing.loadAllItems();

    listing.scope.stop();
    resolveFirstPage([track({ item_id: "track-1" })]);
    await loadAll;

    expect(loadPagedData).toHaveBeenCalledTimes(1);
  });

  describe("loadedParams", () => {
    /** A listing on its second page, whose next answer is up to the test. */
    async function onSecondPage() {
      const loadPagedData = vi
        .fn<LoadPagedDataFn>()
        .mockResolvedValueOnce(tracks(2))
        .mockResolvedValueOnce(tracks(2, "page2-"));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      await listing.loadNextPage();
      let fail!: () => void;
      loadPagedData.mockImplementationOnce(
        () => new Promise((_, reject) => (fail = () => reject(new Error()))),
      );
      return { listing, fail: () => fail() };
    }

    it("stays on the last page that is in while the next one loads, or fails", async () => {
      const { listing, fail } = await onSecondPage();
      expect(listing.loadedParams()?.offset).toBe(2);

      const nextPage = listing.loadNextPage();
      expect(listing.params.value.offset).toBe(4);
      expect(listing.loadedParams()?.offset).toBe(2);

      fail();
      await nextPage;
      expect(listing.loadedParams()?.offset).toBe(2);
    });

    it("has none while the listing starts over, or failed to", async () => {
      const { listing, fail } = await onSecondPage();

      const startOver = listing.loadData(true);
      expect(listing.loadedParams()).toBeUndefined();

      fail();
      await startOver;
      expect(listing.loadedParams()).toBeUndefined();
    });

    it("has none once a filter changed while the next page loads", async () => {
      const { listing } = await onSecondPage();
      void listing.loadNextPage();

      listing.params.value.favoritesOnly = true;
      void listing.loadData(true, undefined, true);

      expect(listing.loadedParams()).toBeUndefined();
    });
  });

  describe("reloadLoadedItems", () => {
    it("re-reads every loaded page in one request without clearing the list", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData
        .mockResolvedValueOnce(tracks(2))
        .mockResolvedValueOnce(tracks(2, "page2-"));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      await listing.loadNextPage();
      const reloaded = tracks(4, "new-");
      loadPagedData.mockImplementationOnce(async () => {
        // the old rows stay listed while the reload is on its way
        expect(listing.pagedItems.value).toHaveLength(4);
        return reloaded;
      });

      await listing.reloadLoadedItems();

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 0, limit: 4 }),
      );
      expect(listing.pagedItems.value.map((item) => item.item_id)).toEqual(
        reloaded.map((item) => item.item_id),
      );
      // the next page still follows on from the pages already loaded
      expect(listing.params.value.offset).toBe(2);
    });

    it("reads the rows again when a page was appended while it was on its way", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData.mockResolvedValueOnce(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      let finishReload: (items: Track[]) => void = () => {};
      loadPagedData.mockImplementationOnce(
        () => new Promise((resolve) => (finishReload = resolve)),
      );
      const reload = listing.reloadLoadedItems();
      loadPagedData.mockResolvedValueOnce(tracks(2, "page2-"));
      await listing.loadNextPage();
      loadPagedData.mockResolvedValueOnce(tracks(4, "new-"));

      finishReload(tracks(2, "stale-"));
      await reload;

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 0, limit: 4 }),
      );
      expect(listing.pagedItems.value.map((item) => item.item_id)).toEqual(
        tracks(4, "new-").map((item) => item.item_id),
      );
    });

    it("waits for a page that is loading before it reads the rows", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData.mockResolvedValueOnce(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      let finishPage: (items: Track[]) => void = () => {};
      loadPagedData.mockImplementationOnce(
        () => new Promise((resolve) => (finishPage = resolve)),
      );
      const page = listing.loadNextPage();
      let reloaded = false;
      const reload = listing.reloadLoadedItems().then(() => (reloaded = true));
      loadPagedData.mockResolvedValueOnce(tracks(4, "new-"));
      await flushPromises();
      // the reload is not done before it has read the rows
      expect(reloaded).toBe(false);

      finishPage(tracks(2, "page2-"));
      await page;
      await reload;

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 0, limit: 4 }),
      );
      expect(listing.pagedItems.value[0].item_id).toBe("new-0");
    });

    it("finishes a waiting reload when the listing goes away", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData.mockResolvedValueOnce(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      loadPagedData.mockImplementationOnce(() => new Promise(() => {}));
      void listing.loadNextPage();
      const reload = listing.reloadLoadedItems();

      listing.scope.stop();

      await expect(reload).resolves.toBeUndefined();
    });

    it("keeps the rows of a newer first page that finished before it", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData.mockResolvedValueOnce(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      let finishReload: (items: Track[]) => void = () => {};
      loadPagedData.mockImplementationOnce(
        () => new Promise((resolve) => (finishReload = resolve)),
      );
      const reload = listing.reloadLoadedItems();
      loadPagedData.mockResolvedValueOnce(tracks(2, "new-"));
      await listing.loadData(true);

      finishReload(tracks(2, "stale-"));
      await reload;

      expect(listing.pagedItems.value[0].item_id).toBe("new-0");
    });

    it("pages on again once the rows were read after a failed page", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData
        .mockResolvedValueOnce(tracks(2))
        .mockRejectedValueOnce(new Error("offline"));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      await listing.loadNextPage();
      expect(listing.loadError.value).toBe(true);
      loadPagedData
        .mockResolvedValueOnce(tracks(2, "new-"))
        .mockResolvedValueOnce(tracks(1, "page2-"));

      await listing.reloadLoadedItems();
      expect(listing.loadError.value).toBe(false);
      await listing.loadNextPage();

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 2 }),
      );
      expect(listing.pagedItems.value.map((item) => item.item_id)).toEqual([
        "new-0",
        "new-1",
        "page2-0",
      ]);
    });

    it("loads the listing from the start when the rows can't be read again", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData.mockResolvedValueOnce(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      loadPagedData.mockRejectedValueOnce(new Error("offline"));
      loadPagedData.mockImplementationOnce(async () => {
        // the rows that may be out of date are gone meanwhile
        expect(listing.pagedItems.value).toEqual([]);
        return tracks(2, "new-");
      });

      await listing.reloadLoadedItems();

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 0, limit: 2 }),
      );
      expect(listing.pagedItems.value.map((item) => item.item_id)).toEqual([
        "new-0",
        "new-1",
      ]);
    });

    it("loads from the start when a newer first page failed meanwhile", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData.mockResolvedValueOnce(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      let finishReload: (items: Track[]) => void = () => {};
      loadPagedData.mockImplementationOnce(
        () => new Promise((resolve) => (finishReload = resolve)),
      );
      const reload = listing.reloadLoadedItems();
      loadPagedData.mockRejectedValueOnce(new Error("offline"));
      await listing.loadData(true);
      expect(listing.loadError.value).toBe(true);
      loadPagedData.mockResolvedValueOnce(tracks(2, "new-"));

      finishReload(tracks(2, "stale-"));
      await reload;

      expect(listing.pagedItems.value[0].item_id).toBe("new-0");
      expect(listing.loadError.value).toBe(false);
    });

    it("shows the sort it read the rows with", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData.mockResolvedValue(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      // a sort change whose load failed left its sort in the params
      listing.params.value.sortField = SortField.SORT_NAME;
      listing.params.value.sortDirection = SortDirection.DESC;

      await listing.reloadLoadedItems();

      expect(listing.displayedSort.value).toEqual({
        sortField: SortField.SORT_NAME,
        sortDirection: SortDirection.DESC,
      });
    });
  });

  describe("loadRow", () => {
    it("resolves right away for a row that is already loaded", async () => {
      const loadPagedData = vi
        .fn<LoadPagedDataFn>()
        .mockResolvedValue(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();

      await expect(listing.loadRow(1)).resolves.toBe(true);
      expect(loadPagedData).toHaveBeenCalledTimes(1);
    });

    it("loads the rows from a page above the row to a page below it", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData
        .mockResolvedValueOnce(tracks(2))
        .mockResolvedValueOnce(tracks(4, "jump-"));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();

      await expect(listing.loadRow(10)).resolves.toBe(true);

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 8, limit: 4, refresh: false }),
      );
      expect(ids(listing.pagedItems.value)).toEqual(ids(tracks(4, "jump-")));
      expect(listing.baseOffset.value).toBe(8);
      // the next page follows on from the loaded rows
      expect(listing.params.value.offset).toBe(10);
      expect(listing.allItemsReceived.value).toBe(false);
    });

    it("marks the end of the listing when the rows below run out", async () => {
      const loadPagedData = vi
        .fn<LoadPagedDataFn>()
        .mockResolvedValue(tracks(60));
      const listing = setupItemsListing({ limit: 50, loadPagedData });

      await listing.loadRow(100);

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 50, limit: 100 }),
      );
      expect(listing.allItemsReceived.value).toBe(true);
    });

    it("only loads the latest row asked for while a page is loading", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      let finishPage: (items: Track[]) => void = () => {};
      loadPagedData.mockImplementationOnce(
        () => new Promise((resolve) => (finishPage = resolve)),
      );
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      const page = listing.loadData();
      const first = listing.loadRow(10);
      const second = listing.loadRow(20);
      loadPagedData.mockResolvedValueOnce(tracks(4, "jump-"));

      await expect(first).resolves.toBe(false);
      finishPage(tracks(2));
      await page;

      await expect(second).resolves.toBe(true);
      expect(loadPagedData).toHaveBeenCalledTimes(2);
      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 18, limit: 4 }),
      );
      expect(listing.baseOffset.value).toBe(18);
    });

    it("keeps the loaded rows when the row fails to load", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData
        .mockResolvedValueOnce(tracks(2))
        .mockRejectedValueOnce(new Error("offline"));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();

      await expect(listing.loadRow(10)).resolves.toBe(false);

      expect(ids(listing.pagedItems.value)).toEqual(ids(tracks(2)));
      expect(listing.baseOffset.value).toBe(0);
      expect(listing.params.value.offset).toBe(0);
      expect(listing.loading.value).toBe(false);
    });

    it("keeps the loaded rows when the row is past the end", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData
        .mockResolvedValueOnce(tracks(2))
        .mockResolvedValueOnce(tracks(1, "short-"));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();

      await expect(listing.loadRow(10)).resolves.toBe(false);

      expect(ids(listing.pagedItems.value)).toEqual(ids(tracks(2)));
      expect(listing.baseOffset.value).toBe(0);
      expect(listing.params.value.offset).toBe(0);
    });
  });

  describe("loadPreviousPage", () => {
    // loads the rows around row 10 with a page size of 2, so row 8 is first
    async function listingAtRow10(loadPagedData = vi.fn<LoadPagedDataFn>()) {
      loadPagedData.mockResolvedValueOnce(tracks(4, "jump-"));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadRow(10);
      return { listing, loadPagedData };
    }

    it("does nothing at the top of the listing", async () => {
      const loadPagedData = vi
        .fn<LoadPagedDataFn>()
        .mockResolvedValue(tracks(2));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadData();
      const onPrepend = vi.fn();

      await expect(listing.loadPreviousPage(onPrepend)).resolves.toBe(false);

      expect(loadPagedData).toHaveBeenCalledTimes(1);
      expect(onPrepend).not.toHaveBeenCalled();
    });

    it("does nothing while another page is loading", async () => {
      const { listing, loadPagedData } = await listingAtRow10();
      loadPagedData.mockImplementationOnce(() => new Promise(() => {}));
      void listing.loadNextPage();

      await expect(listing.loadPreviousPage(vi.fn())).resolves.toBe(false);
      expect(loadPagedData).toHaveBeenCalledTimes(2);
    });

    it("puts the page above in front of the loaded rows", async () => {
      const { listing, loadPagedData } = await listingAtRow10();
      loadPagedData.mockResolvedValueOnce(tracks(2, "above-"));
      const onPrepend = vi.fn(() => {
        // the rows are in place by the time it runs
        expect(listing.pagedItems.value).toHaveLength(6);
        expect(listing.baseOffset.value).toBe(6);
      });

      await expect(listing.loadPreviousPage(onPrepend)).resolves.toBe(true);

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 6, limit: 2, refresh: false }),
      );
      expect(onPrepend).toHaveBeenCalledTimes(1);
      expect(ids(listing.pagedItems.value)).toEqual([
        ...ids(tracks(2, "above-")),
        ...ids(tracks(4, "jump-")),
      ]);
      // paging down still follows on from the rows loaded by the jump
      expect(listing.params.value.offset).toBe(10);
    });

    it("stops the page above at the first row", async () => {
      const loadPagedData = vi.fn<LoadPagedDataFn>();
      loadPagedData
        .mockResolvedValueOnce(tracks(4, "jump-"))
        .mockResolvedValueOnce(tracks(1, "above-"));
      const listing = setupItemsListing({ limit: 2, loadPagedData });
      await listing.loadRow(3);
      expect(listing.baseOffset.value).toBe(1);

      await listing.loadPreviousPage(() => {});

      expect(loadPagedData).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 0, limit: 1 }),
      );
      expect(listing.baseOffset.value).toBe(0);
      expect(listing.pagedItems.value).toHaveLength(5);
    });
  });
});
