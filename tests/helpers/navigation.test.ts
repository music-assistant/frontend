import {
  backFromMediaDetails,
  canGoBack,
  goBack,
  holdHistory,
  returnedByHistory,
} from "@/helpers/navigation";
import { flushPromises } from "@vue/test-utils";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A router on `routeName`, reached from `backEntry` when one is given, and
 * returned to from `forwardEntry` when one is given.
 */
function fakeRouter(
  routeName?: string,
  backEntry: string | null = null,
  forwardEntry: string | null = null,
) {
  const back = vi.fn();
  const push = vi.fn();
  const router = {
    back,
    push,
    currentRoute: { value: { name: routeName } },
    options: { history: { state: { back: backEntry, forward: forwardEntry } } },
  } as unknown as Router;
  return { router, back, push };
}

describe("returnedByHistory", () => {
  it("is true on a view gone back to", () => {
    const { router } = fakeRouter("albums", "/discover", "/albums/library/1");
    expect(returnedByHistory(router)).toBe(true);
  });

  it("is false on a view reached by a new navigation", () => {
    expect(returnedByHistory(fakeRouter("albums", "/discover").router)).toBe(
      false,
    );
  });
});

describe("canGoBack", () => {
  it("is true while history holds an earlier entry", () => {
    expect(canGoBack(fakeRouter("album", "/albums").router)).toBe(true);
  });

  it("is false on a view opened directly", () => {
    expect(canGoBack(fakeRouter("album").router)).toBe(false);
  });
});

describe("goBack", () => {
  it("returns to the previous view when there is one", () => {
    const { router, back, push } = fakeRouter(
      "editplayer",
      "/settings/players",
    );

    goBack(router, { name: "playersettings" });

    expect(back).toHaveBeenCalledOnce();
    expect(push).not.toHaveBeenCalled();
  });

  it("takes the fallback on a view opened directly", () => {
    const { router, back, push } = fakeRouter("editplayer");

    goBack(router, { name: "playersettings" });

    expect(push).toHaveBeenCalledWith({ name: "playersettings" });
    expect(back).not.toHaveBeenCalled();
  });
});

describe("backFromMediaDetails", () => {
  it("returns to the previous view when there is one", () => {
    const { router, back, push } = fakeRouter("album", "/albums");

    backFromMediaDetails(router);

    expect(back).toHaveBeenCalledOnce();
    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    ["album", "albums"],
    ["artist", "artists"],
    ["audiobook", "audiobooks"],
    ["audiobookartist", "audiobooks"],
    ["audiobookartistlisting", "audiobooks"],
    ["collection", "audiobooks"],
    ["genre", "genres"],
    ["playlist", "playlists"],
    ["podcast", "podcasts"],
    ["podcast_episode", "podcasts"],
    ["radio", "radios"],
    ["track", "tracks"],
  ])("goes up from %s opened directly to %s", (details, listing) => {
    const { router, back, push } = fakeRouter(details);

    backFromMediaDetails(router);

    expect(push).toHaveBeenCalledWith({ name: listing });
    expect(back).not.toHaveBeenCalled();
  });

  it("falls back to discover for a route without a listing", () => {
    const { router, push } = fakeRouter("search");

    backFromMediaDetails(router);

    expect(push).toHaveBeenCalledWith({ name: "discover" });
  });

  it("falls back to discover for an unnamed route", () => {
    const { router, push } = fakeRouter(undefined);

    backFromMediaDetails(router);

    expect(push).toHaveBeenCalledWith({ name: "discover" });
  });
});

describe("holdHistory", () => {
  const paths = ["/one", "/two", "/three", "/four"];

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function openPages() {
    const hold = { on: false };
    const router = createRouter({
      history: holdHistory(createMemoryHistory(), () => hold.on),
      routes: paths.map((path) => ({
        path,
        component: { template: "<div />" },
      })),
    });
    for (const path of paths) await router.push(path);
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/three");
    return { router, hold };
  }

  it.each([[[-1]], [[-2]], [[1]], [[-1, -1]]])(
    "undoes the steps %j without the page hearing of them",
    async (steps) => {
      const { router, hold } = await openPages();
      const guard = vi.fn();
      router.beforeEach(guard);

      hold.on = true;
      steps.forEach((step) => router.go(step));
      // closed right after, the steps still belong to the open player
      hold.on = false;
      await vi.runAllTimersAsync();

      expect(router.options.history.location).toBe("/three");
      expect(router.currentRoute.value.path).toBe("/three");
      expect(guard).not.toHaveBeenCalled();

      router.back();
      await flushPromises();
      expect(router.currentRoute.value.path).toBe("/two");
    },
  );

  it("leaves a page alone that opens while held", async () => {
    const { router, hold } = await openPages();
    hold.on = true;

    router.back();
    await router.push("/one");
    await vi.runAllTimersAsync();

    expect(router.currentRoute.value.path).toBe("/one");
    expect(router.options.history.location).toBe("/one");
  });
});
