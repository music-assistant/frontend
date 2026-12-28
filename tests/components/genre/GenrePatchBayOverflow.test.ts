import GenrePatchBayOverflow from "@/components/genre/GenrePatchBayOverflow.vue";
import GenrePatchBayOverflowList from "@/components/genre/GenrePatchBayOverflowList.vue";
import { SEARCH_DEBOUNCE_MS } from "@/composables/useOverflowSearch";
import {
  DOMWrapper,
  enableAutoUnmount,
  flushPromises,
  mount,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { genreTag, genreTagGenre } from "../../fixtures/genreTag";

const { apiMock, storeMock } = vi.hoisted(() => ({
  apiMock: { getGenreTags: vi.fn() },
  storeMock: { isTouchscreen: false },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

const TAGS = [
  genreTag({ tag: "Grunge", count: 5 }),
  genreTag({
    tag: "Ska",
    count: 10,
    genres: [genreTagGenre({ name: "electronic" })],
  }),
  genreTag({
    tag: "Emo",
    count: 2,
    excluded: { track: 0, album: 0, artist: 2 },
  }),
];

enableAutoUnmount(afterEach);

const global = { mocks: { $t: (key: string) => key } };
const mountList = (total = TAGS.length) =>
  mount(GenrePatchBayOverflowList, {
    props: {
      tags: TAGS,
      total,
      hasMore: total > TAGS.length,
      genreId: 1,
      genreName: "Electronic",
    },
    global,
  });
const rows = (wrapper: ReturnType<typeof mountList>) => wrapper.findAll("li");
const names = (wrapper: ReturnType<typeof mountList>) =>
  rows(wrapper).map((row) => row.find(".truncate").text());

describe("GenrePatchBayOverflowList", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.useRealTimers());

  it("sorts by count, with bars on a log scale of the largest", () => {
    const wrapper = mountList();

    expect(names(wrapper)).toEqual(["Ska", "Grunge", "Emo"]);
    const widths = wrapper
      .findAll("[data-bar]")
      .map((bar) => parseFloat((bar.element as HTMLElement).style.width));
    expect(widths[0]).toBe(100);
    expect(widths[1]).toBeCloseTo((Math.log1p(5) / Math.log1p(10)) * 100);
    expect(widths[2]).toBeCloseTo((Math.log1p(2) / Math.log1p(10)) * 100);
  });

  it("marks only an alias, with the genre's display name", () => {
    const wrapper = mount(GenrePatchBayOverflowList, {
      props: {
        tags: [
          genreTag({ tag: "EDM", count: 3 }),
          genreTag({
            tag: "electronic",
            count: 9,
            genres: [genreTagGenre({ name: "electronic", via: "name" })],
          }),
        ],
        total: 2,
        hasMore: false,
        genreId: 1,
        genreName: "Electronic",
      },
      global,
    });

    const [own, alias] = rows(wrapper);
    expect(own.text()).not.toContain("→");
    expect(alias.text()).toContain("→ Electronic");
  });

  it("dims a removed source genre", () => {
    const wrapper = mountList();

    expect(
      rows(wrapper).map((row) => row.find("button").classes("opacity-50")),
    ).toEqual([false, false, true]);
  });

  it("picks a row and asks for the list view", async () => {
    const wrapper = mountList();

    await rows(wrapper)[1].find("button").trigger("click");
    await wrapper
      .findAll("button")
      .find((b) => b.text() === "genre_manage.patchbay_open_list")!
      .trigger("click");

    expect(wrapper.emitted("pick")).toEqual([[TAGS[0]]]);
    expect(wrapper.emitted("openList")).toHaveLength(1);
  });

  it("searches what is loaded when that is everything", async () => {
    const wrapper = mountList();

    await wrapper.find("input").setValue("gru");

    expect(names(wrapper)).toEqual(["Grunge"]);
    expect(apiMock.getGenreTags).not.toHaveBeenCalled();
  });

  it("asks the server while more remain", async () => {
    vi.useFakeTimers();
    apiMock.getGenreTags.mockResolvedValue({
      items: [genreTag({ tag: "Zydeco" })],
    });
    const wrapper = mountList(50);

    await wrapper.find("input").setValue("zy");
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);

    expect(apiMock.getGenreTags).toHaveBeenCalledWith({
      genre_id: 1,
      search: "zy",
      order_by: "count",
      limit: 40,
    });
    expect(names(wrapper)).toEqual(["Zydeco"]);
  });
});

describe("GenrePatchBayOverflow", () => {
  afterEach(() => {
    storeMock.isTouchscreen = false;
  });

  it.each([false, true])(
    "opens the list and closes it on a pick (vertical: %s)",
    async (vertical) => {
      const wrapper = mount(GenrePatchBayOverflow, {
        attachTo: document.body,
        props: {
          hiddenCount: 2,
          tags: TAGS,
          total: 3,
          hasMore: false,
          genreId: 1,
          genreName: "Electronic",
          vertical,
        },
        global,
      });

      const pill = wrapper.find("button");
      expect(pill.attributes("aria-label")).toBe(
        "genre_manage.patchbay_overflow_label",
      );
      await pill.trigger("click");
      await flushPromises();
      const list = wrapper.findComponent(GenrePatchBayOverflowList);
      expect(list.exists()).toBe(true);

      await new DOMWrapper(list.find("li button").element).trigger("click");
      await flushPromises();

      expect(wrapper.emitted("pick")).toEqual([[TAGS[1]]]);
      expect(wrapper.find("button").attributes("aria-expanded")).toBe("false");
    },
  );

  it.each([false, true])(
    "leaves the search field alone on a touch device (vertical: %s)",
    async (vertical) => {
      storeMock.isTouchscreen = true;
      const wrapper = mount(GenrePatchBayOverflow, {
        attachTo: document.body,
        props: {
          hiddenCount: 2,
          tags: TAGS,
          total: 3,
          hasMore: false,
          genreId: 1,
          genreName: "Electronic",
          vertical,
        },
        global,
      });

      await wrapper.find("button").trigger("click");
      await flushPromises();

      // focusing the search field would raise the on-screen keyboard over the list
      expect(document.activeElement).not.toBe(
        document.querySelector("input[type='search'], input"),
      );
      expect(
        document.activeElement?.closest("[data-dismissable-layer]"),
      ).not.toBeNull();
    },
  );
});
