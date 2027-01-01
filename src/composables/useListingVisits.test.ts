import type { StoredState } from "@/composables/useItemsListing";
import { clearListingVisits, useListingVisits } from "./useListingVisits";
import { effectScope, nextTick, reactive, type EffectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { track } from "../../tests/fixtures/track";

const history = vi.hoisted(() => ({
  position: 0,
  forward: null as string | null,
}));
const routeMock = vi.hoisted(() => ({ current: { fullPath: "" } }));
vi.mock("vue-router", () => ({
  useRoute: () => routeMock.current,
  useRouter: () => ({ options: { history: { state: history } } }),
}));

const scopes: EffectScope[] = [];

/** A listing page that is open at this place in history. */
function openAt(position: number, returned = false, backOnly = false) {
  history.position = position;
  history.forward = returned ? "/next" : null;
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() => useListingVisits(backOnly))!;
}

function visit(overrides: Partial<StoredState> = {}): StoredState {
  return {
    path: "libraryalbums",
    carried: false,
    scrollPos: 0,
    pagedItems: [],
    baseOffset: 0,
    allItemsReceived: true,
    params: { offset: 0, limit: 50, sortBy: "name", search: "" },
    displayedSort: {},
    ...overrides,
  };
}

beforeEach(() => {
  clearListingVisits();
  routeMock.current = reactive({ fullPath: "/albums" });
});
afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()));

describe("useListingVisits", () => {
  it("returns to every listing on the way back", () => {
    openAt(1).rememberVisit(visit({ path: "a", scrollPos: 100 }));
    openAt(2).rememberVisit(visit({ path: "b", scrollPos: 200 }));
    openAt(3).rememberVisit(visit({ path: "c", scrollPos: 300 }));

    expect(openAt(2, true).recallVisit("b")?.scrollPos).toBe(200);
    expect(openAt(1, true).recallVisit("a")?.scrollPos).toBe(100);
  });

  it("keeps two visits to the same listing apart", () => {
    openAt(1).rememberVisit(visit({ scrollPos: 100 }));
    openAt(3).rememberVisit(visit({ scrollPos: 300 }));

    const back = openAt(1, true);

    expect(back.recallVisit("libraryalbums")?.scrollPos).toBe(100);
  });

  it("recalls nothing for a listing that is opened anew after another one", () => {
    openAt(1).rememberVisit(visit());
    openAt(2).rememberVisit(visit({ path: "libraryartists" }));

    expect(openAt(1).recallVisit("libraryalbums")).toBeUndefined();
  });

  it("recalls a back-only listing through history alone", () => {
    openAt(1, false, true).rememberVisit(visit({ path: "browse" }));

    expect(openAt(1, false, true).recallVisit("browse")).toBeUndefined();
    expect(openAt(1, true, true).recallVisit("browse")).toBeDefined();
  });

  it("keeps the latest visit while only back-only listings are left since", () => {
    openAt(1).rememberVisit(visit());
    openAt(2, false, true).rememberVisit(visit({ path: "browse" }));
    openAt(3, false, true).forgetVisit("browse/folder");

    expect(openAt(4).recallVisit("libraryalbums")).toBeDefined();
  });

  it("recalls a back-only listing before its parent is loaded", () => {
    openAt(1, false, true).rememberVisit(
      visit({ parentUri: "library://audiobook_collection/1" }),
    );

    expect(openAt(1, true, true).recallVisit("libraryalbums")).toBeDefined();
  });

  it("does not open a back-only listing on the latest visit of its path", () => {
    openAt(1).rememberVisit(visit({ path: "podcast.1" }));

    expect(openAt(2, false, true).recallVisit("podcast.1")).toBeUndefined();
  });

  it("does not return to the same listing of another parent", () => {
    openAt(1).rememberVisit(visit({ parentUri: "library://artist/1" }));

    const back = openAt(1, true);

    expect(
      back.recallVisit("libraryalbums", "library://artist/2"),
    ).toBeUndefined();
  });

  it("recalls the latest visit wherever the listing is opened from", () => {
    openAt(1).rememberVisit(visit({ scrollPos: 100 }));

    const again = openAt(5);

    expect(again.recallVisit("libraryalbums")?.scrollPos).toBe(100);
    expect(again.recallVisit("libraryartists")).toBeUndefined();
  });

  it("has no latest visit once another listing was left, rows or not", () => {
    openAt(1).rememberVisit(visit());
    openAt(2).forgetVisit("libraryartists");

    expect(openAt(3).recallVisit("libraryalbums")).toBeUndefined();
  });

  it("drops the earlier visit of a listing that is left without rows", () => {
    openAt(1).rememberVisit(visit());
    openAt(1, true).forgetVisit("libraryalbums");
    openAt(2).rememberVisit(visit({ path: "libraryartists" }));

    expect(openAt(1, true).recallVisit("libraryalbums")).toBeUndefined();
  });

  it("keeps only the thirty most recent visits", () => {
    for (let position = 1; position <= 31; position++) {
      openAt(position).rememberVisit(visit({ path: `folder ${position}` }));
    }

    expect(openAt(1, true).recallVisit("folder 1")).toBeUndefined();
    expect(openAt(2, true).recallVisit("folder 2")).toBeDefined();
  });

  it("leaves a visit as it was when a page comes in after the listing is left", () => {
    const pagedItems = [track()];
    openAt(1).rememberVisit(visit({ pagedItems }));
    pagedItems.push(track({ item_id: "2" }));

    const back = openAt(1, true).recallVisit("libraryalbums");

    expect(back?.pagedItems).toHaveLength(1);
  });

  it("leaves a visit as it was when the listing goes on from it elsewhere", () => {
    openAt(1).rememberVisit(visit({ pagedItems: [track()] }));
    const goesOn = openAt(3).recallVisit("libraryalbums")!;
    goesOn.pagedItems.push(track({ item_id: "2" }));
    goesOn.params.search = "live";

    const back = openAt(1, true).recallVisit("libraryalbums");

    expect(back?.pagedItems).toHaveLength(1);
    expect(back?.params.search).toBe("");
  });

  it("follows a page that stays open for another history entry", async () => {
    const listing = openAt(1);
    history.position = 2;
    routeMock.current.fullPath = "/albums?genre_ids=1";
    await nextTick();
    // going back has moved history by the time the listing is left
    history.position = 1;
    listing.rememberVisit(visit({ scrollPos: 200 }));
    openAt(3).rememberVisit(visit({ path: "libraryartists" }));

    expect(openAt(2, true).recallVisit("libraryalbums")?.scrollPos).toBe(200);
  });
});
