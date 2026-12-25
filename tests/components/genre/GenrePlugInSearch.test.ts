import GenrePlugInSearch from "@/components/genre/GenrePlugInSearch.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { genreTag, genreTagGenre } from "../../fixtures/genreTag";

const { getGenreTags } = vi.hoisted(() => ({ getGenreTags: vi.fn() }));
vi.mock("@/plugins/api", () => ({
  api: { getGenreTags },
  default: { getGenreTags },
}));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: { error: vi.fn() } }));

const OWN = genreTag({ tag: "Rock", genres: [genreTagGenre()] });
const OTHER = genreTag({ tag: "Punk", genres: [] });

enableAutoUnmount(afterEach);

async function search(text: string) {
  const wrapper = mount(GenrePlugInSearch, {
    props: { genreId: 1, vertical: false },
    global: { mocks: { $t: (key: string) => key } },
  });
  await wrapper.find("input").setValue(text);
  await vi.advanceTimersByTimeAsync(300);
  return wrapper;
}

describe("GenrePlugInSearch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    getGenreTags.mockReset().mockResolvedValue({ items: [OWN, OTHER] });
  });
  afterEach(() => vi.useRealTimers());

  it("offers only tags that do not feed this genre yet", async () => {
    const wrapper = await search(" p ");

    expect(getGenreTags).toHaveBeenCalledWith(
      expect.objectContaining({ search: "p" }),
    );
    expect(wrapper.findAll("li")).toHaveLength(1);
    await wrapper.find("li button").trigger("click");
    expect(wrapper.emitted("pick")).toEqual([[OTHER]]);
  });

  it("says when nothing matches and clears with the query", async () => {
    getGenreTags.mockResolvedValue({ items: [OWN] });
    const wrapper = await search("r");
    expect(wrapper.text()).toContain("genre_manage.patchbay_plug_none");

    await wrapper.find("input").setValue("");

    expect(wrapper.find("ul").exists()).toBe(false);
  });
});
