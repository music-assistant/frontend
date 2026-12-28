import {
  SEARCH_DEBOUNCE_MS,
  useOverflowSearch,
} from "@/composables/useOverflowSearch";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { genreTag } from "../fixtures/genreTag";

const { apiMock, toastMock } = vi.hoisted(() => ({
  apiMock: { getGenreTags: vi.fn() },
  toastMock: { error: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: toastMock }));

const answer = (name: string) => ({ items: [genreTag({ tag: name })] });

let scope = effectScope();

function setup(hasMore: boolean) {
  const more = ref(hasMore);
  const search = scope.run(() =>
    useOverflowSearch({
      tags: () => [genreTag({ tag: "Ska" }), genreTag({ tag: "Emo" })],
      hasMore: () => more.value,
      genreId: () => 1,
    }),
  )!;
  const type = async (text: string) => {
    search.query.value = text;
    await nextTick();
  };
  const names = () => search.matches.value.map((tag) => tag.tag);
  return { ...search, type, names };
}

const settle = () => vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);

describe("useOverflowSearch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    scope = effectScope();
  });
  afterEach(() => {
    scope.stop();
    vi.useRealTimers();
  });

  it("filters what is loaded when that is everything", async () => {
    const { type, names, pending } = setup(false);

    await type(" sk ");
    await settle();

    expect(names()).toEqual(["Ska"]);
    expect(pending.value).toBe(false);
    expect(apiMock.getGenreTags).not.toHaveBeenCalled();
  });

  it("is pending until the server answers, keeping the last answer", async () => {
    apiMock.getGenreTags.mockResolvedValueOnce(answer("Zydeco"));
    const { type, names, pending } = setup(true);

    await type("z");
    expect(pending.value).toBe(true);
    await settle();
    expect([names(), pending.value]).toEqual([["Zydeco"], false]);

    apiMock.getGenreTags.mockResolvedValueOnce(answer("Zouk"));
    await type("zo");
    expect([names(), pending.value]).toEqual([["Zydeco"], true]);
    await settle();
    expect([names(), pending.value]).toEqual([["Zouk"], false]);

    await type("");
    expect(names()).toEqual(["Ska", "Emo"]);
  });

  it("ignores an older answer that arrives last", async () => {
    let answerOld: (value: unknown) => void = () => {};
    apiMock.getGenreTags
      .mockReturnValueOnce(new Promise((resolve) => (answerOld = resolve)))
      .mockResolvedValueOnce(answer("New"));
    const { type, names } = setup(true);

    await type("o");
    await settle();
    await type("ne");
    await settle();
    answerOld(answer("Old"));
    await settle();

    expect(names()).toEqual(["New"]);
  });

  it("reports a failed search and stops waiting", async () => {
    apiMock.getGenreTags.mockRejectedValue(new Error("offline"));
    const { type, pending } = setup(true);

    await type("z");
    await settle();

    expect(toastMock.error).toHaveBeenCalledWith(
      "genre_manage.patchbay_load_failed",
    );
    expect(pending.value).toBe(false);
  });
});
