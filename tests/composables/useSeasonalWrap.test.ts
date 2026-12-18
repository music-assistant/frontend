import { Scope, type StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { seasonalWrap, topTrack } from "../fixtures/seasonalWrap";

const { api, auth, store } = vi.hoisted(() => ({
  api: { state: { value: "initialized" }, getSeasonalWrap: vi.fn() },
  auth: { hasScope: vi.fn() },
  store: { currentUser: undefined as { user_id: string } | undefined },
}));

vi.mock("@/plugins/api", () => ({
  default: api,
  ConnectionState: { INITIALIZED: "initialized" },
}));
vi.mock("@/plugins/auth", () => ({ authManager: auth }));
vi.mock("@/plugins/store", () => ({ store }));

// the state is module level, so every test starts from a fresh module
async function freshComposable() {
  vi.resetModules();
  const { useSeasonalWrap } = await import("@/composables/useSeasonalWrap");
  return useSeasonalWrap;
}

beforeEach(() => {
  api.state.value = "initialized";
  api.getSeasonalWrap.mockReset();
  auth.hasScope.mockImplementation((scope) => scope === Scope.LIBRARY_READ);
  store.currentUser = { user_id: "anna" };
});

describe("useSeasonalWrap", () => {
  it("loads the wrap and names it", async () => {
    api.getSeasonalWrap.mockResolvedValue(
      seasonalWrap({
        top_tracks: [
          topTrack("Hello", 41, "album"),
          topTrack("No cover", 39),
          topTrack("Same album", 37, "album"),
          topTrack("Opal", 33, "opal"),
        ],
      }),
    );
    const useSeasonalWrap = await freshComposable();
    const { wrap, months, hours, artwork, load } = useSeasonalWrap();

    await load();

    expect(wrap.value?.summary.total_plays).toBe(1_612);
    expect(months.value).toBe("Dec to Feb");
    expect(hours.value).toBe("About 94 hours");
    expect(artwork.value).toEqual([
      "https://img.example/album.jpg",
      "https://img.example/opal.jpg",
    ]);
  });

  it("asks again on a later connection and keeps the wrap held when that fails", async () => {
    const held = seasonalWrap();
    api.getSeasonalWrap
      .mockResolvedValueOnce(held)
      .mockRejectedValueOnce(new Error("connection lost"));
    const useSeasonalWrap = await freshComposable();
    const { wrap, load } = useSeasonalWrap();

    await load();
    await load();

    expect(api.getSeasonalWrap).toHaveBeenCalledTimes(2);
    expect(wrap.value).toBe(held);
  });

  it.each(["succeeds", "fails"])(
    "is loading until the request %s",
    async (outcome) => {
      const request = Promise.withResolvers<StatisticsSeasonalWrap | null>();
      api.getSeasonalWrap.mockReturnValue(request.promise);
      const useSeasonalWrap = await freshComposable();
      const { loading, load } = useSeasonalWrap();

      const loaded = load();
      expect(loading.value).toBe(true);

      if (outcome === "succeeds") request.resolve(seasonalWrap());
      else request.reject(new Error("connection lost"));
      await loaded;
      expect(loading.value).toBe(false);
    },
  );

  it("is not loading again on a later request", async () => {
    api.getSeasonalWrap
      .mockResolvedValueOnce(null)
      .mockReturnValueOnce(new Promise(() => {}));
    const useSeasonalWrap = await freshComposable();
    const { loading, load } = useSeasonalWrap();
    await load();

    void load();

    expect(loading.value).toBe(false);
  });

  it("is loading again for the first request of another user", async () => {
    api.getSeasonalWrap
      .mockResolvedValueOnce(null)
      .mockReturnValueOnce(new Promise(() => {}));
    const useSeasonalWrap = await freshComposable();
    const { loading, load } = useSeasonalWrap();
    await load();

    store.currentUser = { user_id: "ben" };
    void load();

    expect(loading.value).toBe(true);
  });

  it("asks nothing of a user who may not read the library", async () => {
    auth.hasScope.mockReturnValue(false);
    const useSeasonalWrap = await freshComposable();

    await useSeasonalWrap().load();

    expect(api.getSeasonalWrap).not.toHaveBeenCalled();
  });

  it("drops the wrap held when another user signs in", async () => {
    const own = seasonalWrap({ top_tracks: [topTrack("Opal", 33, "opal")] });
    api.getSeasonalWrap
      .mockResolvedValueOnce(seasonalWrap())
      .mockRejectedValueOnce(new Error("connection lost"))
      .mockResolvedValueOnce(own);
    const useSeasonalWrap = await freshComposable();
    const { wrap, load } = useSeasonalWrap();
    await load();

    store.currentUser = { user_id: "ben" };
    await load();
    expect(wrap.value).toBeNull();

    await load();
    expect(wrap.value).toBe(own);
  });

  it("closes the dialog when the wrap held is dropped", async () => {
    api.getSeasonalWrap
      .mockResolvedValueOnce(seasonalWrap())
      .mockResolvedValueOnce(null);
    const useSeasonalWrap = await freshComposable();
    const { open, load } = useSeasonalWrap();
    await load();
    open.value = true;

    await load();
    await nextTick();

    expect(open.value).toBe(false);
  });

  it("waits for the connection before it asks", async () => {
    api.state.value = "reconnecting";
    api.getSeasonalWrap.mockResolvedValue(null);
    const useSeasonalWrap = await freshComposable();
    const { wrap, load } = useSeasonalWrap();

    await load();
    expect(api.getSeasonalWrap).not.toHaveBeenCalled();

    api.state.value = "initialized";
    await load();
    expect(api.getSeasonalWrap).toHaveBeenCalledOnce();
    expect(wrap.value).toBeNull();
  });

  it("shares whether the dialog is open", async () => {
    const useSeasonalWrap = await freshComposable();

    useSeasonalWrap().open.value = true;

    expect(useSeasonalWrap().open.value).toBe(true);
  });
});
