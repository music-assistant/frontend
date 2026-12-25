import { useItemGenres } from "@/composables/useItemGenres";
import type { Genre } from "@/plugins/api/interfaces";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { artist } from "../fixtures/artist";
import { genre } from "../fixtures/genre";
import { withSetup } from "./withSetup";

const { getGenres, getSources } = vi.hoisted(() => ({
  getGenres: vi.fn(),
  getSources: vi.fn(),
}));
vi.mock("@/plugins/api", () => ({
  api: {
    getGenresForMediaItem: getGenres,
    getGenreSourcesForMediaItem: getSources,
  },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const ROCK = genre({ item_id: "7", name: "Rock" });

describe("useItemGenres", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getGenres.mockResolvedValue([ROCK]);
    getSources.mockResolvedValue([
      { genre_id: 7, tags: [], is_manual: true, is_derived: false },
    ]);
  });

  it("loads genres and why a library item has them", async () => {
    const { result } = withSetup(() => useItemGenres(() => artist()));
    await flushPromises();

    expect(result.genres.value).toEqual([ROCK]);
    expect(result.sourceText(ROCK)).toBe("genre_manage.source_manual");
  });

  it("asks for no sources of a provider item and survives a failure", async () => {
    getGenres.mockRejectedValue(new Error("offline"));
    const { result } = withSetup(() =>
      useItemGenres(() => artist({ provider: "spotify" })),
    );
    await flushPromises();

    expect(getSources).not.toHaveBeenCalled();
    expect(result.genres.value).toEqual([]);
  });

  it("keeps a late answer for the previous item from replacing the current one", async () => {
    let answerFirst!: (genres: Genre[]) => void;
    getGenres.mockReturnValueOnce(
      new Promise<Genre[]>((resolve) => (answerFirst = resolve)),
    );
    const item = ref(artist({ item_id: "1" }));
    const { result } = withSetup(() => useItemGenres(() => item.value));

    item.value = artist({ item_id: "2" });
    await flushPromises();
    answerFirst([genre({ item_id: "9", name: "Stale" })]);
    await flushPromises();

    expect(result.genres.value).toEqual([ROCK]);
  });
});
