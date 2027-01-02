import { useRecentSearches } from "@/composables/useRecentSearches";
import type { MusicAssistantApi } from "@/plugins/api";
import { store } from "@/plugins/store";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { user } from "../fixtures/user";

const { updateUser, toast } = vi.hoisted(() => ({
  updateUser: vi.fn<MusicAssistantApi["updateUser"]>(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({ api: { updateUser } }));
vi.mock("@/plugins/auth", () => ({ authManager: {} }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("@/plugins/store", async () => {
  const { reactive } = await import("vue");
  return { store: reactive({ currentUser: undefined }) };
});
vi.mock("vue-sonner", () => ({ toast }));

/** Keep the next write on its way until the returned function lands it. */
function holdNextWrite() {
  let land: () => void = () => {};
  updateUser.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        land = () => resolve(user());
      }),
  );
  return () => land();
}

/** The preferences the server was last handed. */
function lastWrite() {
  return updateUser.mock.lastCall?.[1].preferences;
}

beforeEach(() => {
  vi.clearAllMocks();
  updateUser.mockResolvedValue(user());
  store.currentUser = user({
    preferences: { theme: "dark", "search.recent": ["queen", "abba", "muse"] },
  });
});

describe("useRecentSearches", () => {
  it("removes only that search", async () => {
    const { recentSearches, removeRecentSearch } = useRecentSearches();

    await removeRecentSearch("abba");

    expect(recentSearches.value).toEqual(["queen", "muse"]);
    expect(lastWrite()).toEqual({
      theme: "dark",
      "search.recent": ["queen", "muse"],
    });
    expect(toast.success).toHaveBeenCalledExactlyOnceWith(
      "recent_search_removed",
    );
  });

  it("hides quick removals at once and keeps them all", async () => {
    const landFirst = holdNextWrite();
    const { recentSearches, removeRecentSearch } = useRecentSearches();

    void removeRecentSearch("queen");
    void removeRecentSearch("abba");
    await flushPromises();
    expect(updateUser).toHaveBeenCalledOnce();
    expect(recentSearches.value).toEqual(["muse"]);

    landFirst();
    await flushPromises();
    expect(recentSearches.value).toEqual(["muse"]);
    expect(lastWrite()).toMatchObject({ "search.recent": ["muse"] });
  });

  it("puts the search back when the server refuses", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    updateUser.mockRejectedValueOnce(new Error("boom"));
    const { recentSearches, removeRecentSearch } = useRecentSearches();

    await removeRecentSearch("abba");

    expect(recentSearches.value).toEqual(["queen", "abba", "muse"]);
    // the api would otherwise show a toast of its own
    expect(updateUser.mock.lastCall?.[2]).toEqual({
      suppressGlobalError: true,
    });
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "recent_search_remove_failed",
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("does not bring a search being removed back with a new one", async () => {
    const landEarlier = holdNextWrite();
    const { recentSearches, addRecentSearch, removeRecentSearch } =
      useRecentSearches();

    addRecentSearch("blur");
    void removeRecentSearch("queen");
    await flushPromises();
    // the removal still waits for the first write
    addRecentSearch("oasis");
    landEarlier();
    await flushPromises();

    expect(recentSearches.value).toEqual(["oasis", "blur", "abba", "muse"]);
    expect(lastWrite()).toMatchObject({
      "search.recent": ["oasis", "blur", "abba", "muse"],
    });
  });

  it("does not lose a search to a new one when its removal is refused", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    updateUser.mockRejectedValueOnce(new Error("boom"));
    const { recentSearches, addRecentSearch, removeRecentSearch } =
      useRecentSearches();

    void removeRecentSearch("queen");
    addRecentSearch("oasis");
    await flushPromises();

    expect(recentSearches.value).toEqual(["oasis", "queen", "abba", "muse"]);
    expect(lastWrite()).toMatchObject({
      "search.recent": ["oasis", "queen", "abba", "muse"],
    });
  });

  it("removes a search that is being saved again in other capitals", async () => {
    const landAddition = holdNextWrite();
    const { recentSearches, addRecentSearch, removeRecentSearch } =
      useRecentSearches();

    addRecentSearch("Queen");
    // the list still has the old spelling
    void removeRecentSearch("queen");
    await flushPromises();
    expect(recentSearches.value).toEqual(["abba", "muse"]);

    landAddition();
    await flushPromises();
    expect(recentSearches.value).toEqual(["abba", "muse"]);
    expect(lastWrite()).toMatchObject({ "search.recent": ["abba", "muse"] });
  });

  it("removes a first search the server refused to save", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    updateUser.mockRejectedValueOnce(new Error("boom"));
    store.currentUser = user({ preferences: {} });
    const { recentSearches, addRecentSearch, removeRecentSearch } =
      useRecentSearches();

    addRecentSearch("blur");
    await removeRecentSearch("blur");

    expect(recentSearches.value).toEqual([]);
    expect(toast.success).toHaveBeenCalledOnce();
  });
});
