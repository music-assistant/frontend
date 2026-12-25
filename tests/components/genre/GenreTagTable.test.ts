import GenreTagTable from "@/components/genre/GenreTagTable.vue";
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  RouterLinkStub,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { dropdownMenuStubs } from "../../fixtures/dropdownMenu";
import { genreTag, genreTagGenre } from "../../fixtures/genreTag";

const { apiMock, toastMock, asIs } = vi.hoisted(() => ({
  apiMock: {
    getGenreTags: vi.fn(),
    mapGenreTag: vi.fn(),
    ignoreGenreTag: vi.fn(),
    tagToOwnGenre: vi.fn(),
    promoteGenreAlias: vi.fn(),
  },
  toastMock: { success: vi.fn(), error: vi.fn() },
  asIs: { value: false },
}));
vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: toastMock }));
vi.mock("@/composables/useGenreTagsAsIs", () => ({
  useGenreTagsAsIs: () => ref(asIs.value),
}));
vi.mock("@/components/genre/MapTagDialog.vue", () => ({
  default: {
    name: "MapTagDialog",
    props: ["open", "tags", "initialGenreIds"],
    emits: ["confirm"],
    template: "<div />",
  },
}));

const ROWS = [
  genreTag({ tag: "Heavy" }),
  genreTag({ tag: "Noise", genres: [], status: "excluded" }),
];

enableAutoUnmount(afterEach);

async function mountTable(rows = ROWS) {
  apiMock.getGenreTags.mockResolvedValue({ items: rows, total: rows.length });
  const wrapper = mount(GenreTagTable, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        ...dropdownMenuStubs,
        RouterLink: RouterLinkStub,
        TooltipProvider: true,
        Tooltip: true,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

type Table = Awaited<ReturnType<typeof mountTable>>;

const click = async (wrapper: Table, text: string, row?: number) => {
  const scope = row === undefined ? wrapper : wrapper.findAll("tbody tr")[row];
  await scope
    .findAll("button")
    .find((b) => b.text() === `genre_manage.${text}`)!
    .trigger("click");
  await flushPromises();
};
const dialog = (wrapper: Table) =>
  wrapper.findComponent({ name: "MapTagDialog" });

describe("GenreTagTable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    asIs.value = false;
  });
  afterEach(() => vi.useRealTimers());

  it("maps one tag, starting from the genres it has now", async () => {
    const wrapper = await mountTable();

    await click(wrapper, "tag_map_to", 0);
    expect(dialog(wrapper).props()).toMatchObject({
      open: true,
      tags: ["Heavy"],
      initialGenreIds: ["1"],
    });
    dialog(wrapper).vm.$emit("confirm", ["2", "3"]);
    await flushPromises();

    expect(apiMock.mapGenreTag).toHaveBeenCalledWith("Heavy", [2, 3]);
    expect(dialog(wrapper).props("open")).toBe(false);
    expect(apiMock.getGenreTags).toHaveBeenCalledTimes(2);
  });

  it("refuses to map a tag that is a genre's own name", async () => {
    const wrapper = await mountTable([
      genreTag({ tag: "Rock", genres: [genreTagGenre({ via: "name" })] }),
    ]);

    await click(wrapper, "tag_map_to", 0);
    dialog(wrapper).vm.$emit("confirm", ["2"]);
    await flushPromises();

    expect(apiMock.mapGenreTag).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalledWith(
      "genre_manage.map_tag_is_genre",
    );
  });

  it("tells the user when the source genres fail to load", async () => {
    apiMock.getGenreTags.mockRejectedValue(new Error("offline"));
    mount(GenreTagTable, {
      global: {
        mocks: { $t: (key: string) => key },
        stubs: { ...dropdownMenuStubs, TooltipProvider: true, Tooltip: true },
      },
    });
    await flushPromises();

    expect(toastMock.error).toHaveBeenCalledWith(
      "genre_manage.tags_load_failed",
    );
  });

  it("offers no bulk mapping while genre tags are kept as is", async () => {
    asIs.value = true;
    const wrapper = await mountTable();

    await wrapper.find("thead button[role='checkbox']").trigger("click");

    const labels = wrapper.findAll("button").map((b) => b.text());
    expect(labels).toContain("genre_manage.tag_ignore");
    expect(labels).not.toContain("genre_manage.tag_map_to");
  });

  it("applies bulk actions to the selected tags", async () => {
    const wrapper = await mountTable();

    await wrapper.find("thead button[role='checkbox']").trigger("click");
    await click(wrapper, "tag_ignore");

    expect(apiMock.ignoreGenreTag.mock.calls).toEqual([["Heavy"], ["Noise"]]);
    expect(toastMock.success).toHaveBeenCalledWith("genre_manage.tag_ignored");
  });

  it("stops ignoring an ignored tag and makes an alias its own genre", async () => {
    const wrapper = await mountTable();

    await click(wrapper, "tag_stop_ignoring", 1);
    await click(wrapper, "tag_make_own_genre", 0);

    expect(apiMock.tagToOwnGenre).toHaveBeenCalledWith("Noise");
    expect(apiMock.promoteGenreAlias).toHaveBeenCalledWith("1", "Heavy");
  });

  it("offers no remapping when the server keeps genres as tagged", async () => {
    asIs.value = true;

    const wrapper = await mountTable();

    expect(wrapper.text()).not.toContain("genre_manage.tag_map_to");
    expect(wrapper.text()).toContain("genre_manage.tag_ignore");
  });

  it("reports a failed action", async () => {
    apiMock.ignoreGenreTag.mockRejectedValue(new Error("no"));
    const wrapper = await mountTable();

    await click(wrapper, "tag_ignore", 0);

    expect(toastMock.error).toHaveBeenCalledWith(
      "genre_manage.tag_ignore_failed",
    );
  });

  it("searches from the first page after a pause", async () => {
    const wrapper = await mountTable();
    vi.useFakeTimers();

    await wrapper.find("input").setValue("heav");
    await vi.advanceTimersByTimeAsync(300);

    expect(apiMock.getGenreTags).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: "heav", offset: 0 }),
    );
  });
});
