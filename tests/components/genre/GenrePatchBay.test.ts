import GenrePatchBay from "@/components/genre/GenrePatchBay.vue";
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GenreTag } from "@/plugins/api/interfaces";
import { genre } from "../../fixtures/genre";
import { genreTag, genreTagGenre } from "../../fixtures/genreTag";

const { apiMock, push, toastMock } = vi.hoisted(() => ({
  apiMock: {
    getGenreTags: vi.fn(),
    getGenre: vi.fn(),
    mapGenreTag: vi.fn(),
    subscribe: vi.fn(() => () => {}),
  },
  push: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-router", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${Object.values(params).join(",")}` : key,
}));
vi.mock("vue-sonner", () => ({ toast: toastMock }));
vi.mock("@/components/discover/EditorialGenreTile.vue", () => ({
  default: { name: "EditorialGenreTile", template: "<div />" },
}));
vi.mock("@/components/discover/editorialArtwork", () => ({
  bannerBackground: "",
  itemArtwork: () => ({}),
  usesGenreIconTreatment: () => true,
}));
vi.mock("@/components/genre/UnplugTagDialog.vue", () => ({
  default: {
    name: "UnplugTagDialog",
    props: ["open", "tag", "initialTargetId"],
    template: "<div />",
  },
}));
vi.mock("@/components/genre/RemoveAliasDialog.vue", () => ({
  default: { name: "RemoveAliasDialog", template: "<div />" },
}));

const ROCK = genre({ item_id: "1", name: "Rock" });
const METAL = genreTagGenre({ genre_id: 2, name: "Metal" });
const PAGE = {
  items: [
    genreTag({ tag: "Heavy", count: 5, genres: [genreTagGenre(), METAL] }),
    genreTag({ tag: "Rock", genres: [genreTagGenre({ via: "name" })] }),
  ],
  total: 3,
  unused_aliases: [],
  inherited: { track: 0, album: 0, artist: 0 },
};

enableAutoUnmount(afterEach);

const stubViewport = (width: number) =>
  vi.stubGlobal("matchMedia", (query: string) => {
    const [, bound, px] = /(min|max)-width: (\d+)px/.exec(query)!;
    return {
      matches: bound === "max" ? width <= Number(px) : width >= Number(px),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
  });

async function mountBay(width = 1000) {
  stubViewport(width);
  const wrapper = mount(GenrePatchBay, {
    props: { genre: ROCK },
    global: {
      mocks: {
        $t: (key: string, params?: { counts?: string }) =>
          params?.counts ? `${key}(${params.counts})` : key,
      },
      directives: { hold: {} },
    },
  });
  await flushPromises();
  return wrapper;
}

const button = (wrapper: VueWrapper, text: string) =>
  wrapper
    .findAll("button")
    .find((b) => b.text().replace("genre_manage.", "").startsWith(text));
const unplugDialog = (wrapper: VueWrapper) =>
  wrapper.findComponent({ name: "UnplugTagDialog" });

describe("GenrePatchBay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.getGenreTags.mockResolvedValue(PAGE);
    apiMock.getGenre.mockResolvedValue(genre({ item_id: "2" }));
    apiMock.mapGenreTag.mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("shows the source tags and the other genres they feed", async () => {
    const wrapper = await mountBay();

    expect(apiMock.getGenreTags).toHaveBeenCalledWith({
      genre_id: 1,
      order_by: "count",
      limit: 40,
    });
    expect(button(wrapper, "Heavy")).toBeDefined();
    expect(button(wrapper, "Metal")).toBeDefined();
  });

  it("reports a failed load", async () => {
    apiMock.getGenreTags.mockRejectedValue(new Error("offline"));

    await mountBay();

    expect(toastMock.error).toHaveBeenCalledWith(
      "genre_manage.patchbay_load_failed",
    );
  });

  it("offers unplug for an alias tag only", async () => {
    const wrapper = await mountBay();

    await button(wrapper, "Rock")!.trigger("click");
    expect(button(wrapper, "patchbay_unplug")).toBeUndefined();

    await button(wrapper, "Heavy")!.trigger("click");
    await button(wrapper, "patchbay_unplug")!.trigger("click");

    expect(unplugDialog(wrapper).props()).toMatchObject({
      open: true,
      tag: "Heavy",
      initialTargetId: null,
    });
  });

  it("moves a picked tag to a genre it does not feed", async () => {
    apiMock.getGenreTags.mockResolvedValue({
      ...PAGE,
      items: [
        ...PAGE.items,
        genreTag({ tag: "Grunge", genres: [genreTagGenre()] }),
      ],
    });
    const wrapper = await mountBay();

    await button(wrapper, "Grunge")!.trigger("click");
    await button(wrapper, "Metal")!.trigger("click");

    expect(unplugDialog(wrapper).props()).toMatchObject({
      tag: "Grunge",
      initialTargetId: "2",
    });
  });

  it("plugs a searched tag into the genre and reloads", async () => {
    const wrapper = await mountBay();
    vi.useFakeTimers();
    apiMock.getGenreTags.mockResolvedValue({
      ...PAGE,
      items: [genreTag({ tag: "Punk", genres: [METAL] })],
    });

    await wrapper.find("input").setValue("pu");
    await vi.advanceTimersByTimeAsync(300);
    await button(wrapper, "Punk")!.trigger("click");
    await button(wrapper, "patchbay_plug_add")!.trigger("click");
    await flushPromises();

    expect(apiMock.mapGenreTag).toHaveBeenCalledWith("Punk", [2, 1]);
    expect(wrapper.emitted("reload")).toHaveLength(1);
  });

  it("turns upright below 768px, with the inspector under the genres", async () => {
    const upright = await mountBay(767);
    expect(upright.find("aside").classes()).toContain("order-4");
    expect(upright.find("[data-dragging]").classes()).toContain("flex-col");

    const flat = await mountBay(768);
    expect(flat.find("aside").exists()).toBe(false);
    expect(flat.find("[data-dragging]").classes()).toContain("grid");
  });

  it("puts the inspector beside the bay on a wide screen", async () => {
    const wrapper = await mountBay(1280);

    expect(wrapper.find("aside").classes()).toContain("border-l");
  });

  it("says what was removed from the genre in the inspector and legend", async () => {
    apiMock.getGenreTags.mockResolvedValue({
      ...PAGE,
      items: [
        genreTag({
          tag: "Ska",
          excluded: { track: 0, album: 0, artist: 1 },
          genres: [genreTagGenre()],
        }),
      ],
    });
    const wrapper = await mountBay(1280);
    expect(wrapper.text()).not.toContain("patchbay_excluded");
    expect(wrapper.text()).toContain("patchbay_legend_removed");

    await button(wrapper, "Ska")!.trigger("click");

    expect(wrapper.find("aside").text()).toContain(
      "patchbay_excluded(genre_manage.n_artists:1)",
    );
  });

  it("notes the items inherited from tracks in the legend", async () => {
    const without = await mountBay();
    expect(without.text()).not.toContain("patchbay_inherited");

    apiMock.getGenreTags.mockResolvedValue({
      ...PAGE,
      inherited: { track: 0, album: 3, artist: 2 },
    });
    const wrapper = await mountBay();

    expect(wrapper.text()).toContain(
      "patchbay_inherited(genre_manage.n_albums:3, genre_manage.n_artists:2)",
    );
  });

  it("drops a selection that a reload takes away", async () => {
    const wrapper = await mountBay(1280);
    await button(wrapper, "Heavy")!.trigger("click");
    apiMock.getGenreTags.mockResolvedValue({
      ...PAGE,
      items: [PAGE.items[1]],
    });

    wrapper.findComponent({ name: "UnplugTagDialog" }).vm.$emit("done");
    await flushPromises();

    expect(wrapper.find("aside").text()).toContain("patchbay_inspector_hint");
  });

  describe("with many source genres", () => {
    const many = (length: number) =>
      Array.from({ length }, (_, i) =>
        genreTag({ tag: `Sub ${i}`, count: length - i }),
      );
    const pills = (wrapper: VueWrapper) =>
      wrapper
        .findAllComponents({ name: "GenrePatchBayTag" })
        .map((pill) => pill.props("tag").tag);
    const overflow = (wrapper: VueWrapper) =>
      wrapper.findComponent({ name: "GenrePatchBayOverflow" });

    beforeEach(() => {
      apiMock.getGenreTags.mockResolvedValue({
        ...PAGE,
        items: many(12),
        total: 12,
      });
    });

    it.each([
      [1280, 8, 4],
      [767, 5, 7],
    ])("cables the biggest at %ipx", async (width, shown, hidden) => {
      const wrapper = await mountBay(width);

      expect(pills(wrapper)).toHaveLength(shown);
      expect(overflow(wrapper).props("hiddenCount")).toBe(hidden);
    });

    const pickRow = async (wrapper: VueWrapper, tag: GenreTag) => {
      overflow(wrapper).vm.$emit("pick", tag);
      await flushPromises();
    };
    const escape = (wrapper: VueWrapper) =>
      wrapper.find("section").trigger("keydown", { key: "Escape" });

    it("patches in a picked one until the selection is cleared", async () => {
      const wrapper = await mountBay(1280);

      await pickRow(wrapper, many(12)[10]);

      expect(pills(wrapper).at(-1)).toBe("Sub 10");
      expect(overflow(wrapper).props("hiddenCount")).toBe(3);
      expect(wrapper.find("aside").text()).toContain("Sub 10");

      await escape(wrapper);

      expect(pills(wrapper)).toHaveLength(8);
      expect(overflow(wrapper).props("hiddenCount")).toBe(4);
    });

    it("gives the picked one a colour of its own", async () => {
      const wrapper = await mountBay(1280);

      await pickRow(wrapper, many(12)[10]);

      const colours = wrapper
        .findAllComponents({ name: "GenrePatchBayTag" })
        .map((pill) => pill.props("colour"));
      expect(new Set(colours).size).toBe(9);
    });

    it("patches in one that is not loaded without another request", async () => {
      apiMock.getGenreTags.mockResolvedValue({
        ...PAGE,
        items: many(40),
        total: 50,
      });
      const wrapper = await mountBay(1280);
      apiMock.getGenreTags.mockClear();

      await pickRow(wrapper, genreTag({ tag: "Zydeco" }));

      expect(pills(wrapper).at(-1)).toBe("Zydeco");
      expect(wrapper.find("aside").text()).toContain("Zydeco");
      expect(overflow(wrapper).props()).toMatchObject({
        hiddenCount: 41,
        hasMore: true,
      });

      await escape(wrapper);

      expect(pills(wrapper)).not.toContain("Zydeco");
      expect(overflow(wrapper).props("tags")).toHaveLength(40);
      expect(apiMock.getGenreTags).not.toHaveBeenCalled();
    });

    it("loads a longer page from the list", async () => {
      const wrapper = await mountBay(1280);

      overflow(wrapper).vm.$emit("showMore");
      await flushPromises();

      expect(apiMock.getGenreTags).toHaveBeenLastCalledWith(
        expect.objectContaining({ limit: 80 }),
      );
    });

    it("hands on the wish for the list view", async () => {
      const wrapper = await mountBay(1280);

      overflow(wrapper).vm.$emit("openList");

      expect(wrapper.emitted("openList")).toHaveLength(1);
    });
  });
});
