import { RELOAD_DEBOUNCE_MS, useBayTags } from "@/composables/useBayTags";
import { EventType, TaskStatus } from "@/plugins/api/interfaces";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref } from "vue";
import { genreTag } from "../fixtures/genreTag";

const { apiMock, handlers, unsubscribe, toastMock } = vi.hoisted(() => {
  const handlers: Record<string, (event: unknown) => void> = {};
  const unsubscribe = vi.fn();
  return {
    handlers,
    unsubscribe,
    apiMock: {
      getGenreTags: vi.fn(),
      subscribe: vi.fn((type: string, callback: (event: unknown) => void) => {
        handlers[type] = callback;
        return unsubscribe;
      }),
    },
    toastMock: { error: vi.fn() },
  };
});

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: toastMock }));

const URI = "library://genre/1";

const page = (name: string) => ({
  items: [genreTag({ tag: name })],
  total: 1,
  unused_aliases: [],
  inherited: { track: 0, album: 0, artist: 0 },
});

const scanUpdate = (status: TaskStatus, domain = "genre_mapping_scan") =>
  handlers[EventType.TASKS_UPDATED]({
    data: [{ id: "scan", status, metadata: { task_domain: domain } }],
  });
const itemUpdate = (uri: string) =>
  handlers[EventType.MEDIA_ITEM_UPDATED]({ object_id: uri });

let scope = effectScope();

async function setup() {
  const itemId = ref("1");
  const bay = scope.run(() =>
    useBayTags(
      () => itemId.value,
      () => URI,
    ),
  )!;
  await flushPromises();
  apiMock.getGenreTags.mockClear();
  return { itemId, ...bay };
}

describe("useBayTags", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    scope = effectScope();
    apiMock.getGenreTags.mockResolvedValue(page("Ska"));
  });
  afterEach(() => {
    scope.stop();
    vi.useRealTimers();
  });

  it("loads once after a burst of updates of this genre only", async () => {
    await setup();

    itemUpdate("library://genre/2");
    await vi.advanceTimersByTimeAsync(RELOAD_DEBOUNCE_MS);
    expect(apiMock.getGenreTags).not.toHaveBeenCalled();

    itemUpdate(URI);
    await vi.advanceTimersByTimeAsync(RELOAD_DEBOUNCE_MS - 1);
    itemUpdate(URI);
    await vi.advanceTimersByTimeAsync(RELOAD_DEBOUNCE_MS);

    expect(apiMock.getGenreTags).toHaveBeenCalledTimes(1);
  });

  it("loads again when a genre scan finishes", async () => {
    await setup();

    scanUpdate(TaskStatus.SUCCESS);
    scanUpdate(TaskStatus.RUNNING, "music_sync");
    scanUpdate(TaskStatus.SUCCESS, "music_sync");
    scanUpdate(TaskStatus.RUNNING);
    await vi.advanceTimersByTimeAsync(RELOAD_DEBOUNCE_MS);
    expect(apiMock.getGenreTags).not.toHaveBeenCalled();

    scanUpdate(TaskStatus.SUCCESS);
    scanUpdate(TaskStatus.SUCCESS);
    await vi.advanceTimersByTimeAsync(RELOAD_DEBOUNCE_MS);

    expect(apiMock.getGenreTags).toHaveBeenCalledTimes(1);
  });

  it("ignores an older answer that arrives last", async () => {
    const { tags, loading, load } = await setup();
    let answerOld: (value: unknown) => void = () => {};
    apiMock.getGenreTags
      .mockReturnValueOnce(new Promise((resolve) => (answerOld = resolve)))
      .mockResolvedValueOnce(page("New"));

    const old = load();
    await load();
    answerOld(page("Old"));
    await old;

    expect(tags.value.map((tag) => tag.tag)).toEqual(["New"]);
    expect(loading.value).toBe(false);
  });

  it("stays quiet about an older request that fails last", async () => {
    const { load } = await setup();
    let failOld: (reason: Error) => void = () => {};
    apiMock.getGenreTags.mockReturnValueOnce(
      new Promise((_, reject) => (failOld = reject)),
    );

    const old = load();
    await load();
    failOld(new Error("offline"));
    await old;

    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it("keeps a pinned one until a reload brings its own copy", async () => {
    const { tags, pin, load } = await setup();
    const names = () => tags.value.map((tag) => tag.tag);

    pin(genreTag({ tag: "Zydeco" }));
    await load();
    expect(names()).toEqual(["Ska", "Zydeco"]);

    apiMock.getGenreTags.mockResolvedValue(page("Zydeco"));
    await load();
    expect(names()).toEqual(["Zydeco"]);

    apiMock.getGenreTags.mockResolvedValue(page("Ska"));
    await load();
    expect(names()).toEqual(["Ska"]);
  });

  it("loads once on a genre switch, also from a longer page", async () => {
    const { itemId, showMore } = await setup();

    itemId.value = "2";
    await flushPromises();
    expect(apiMock.getGenreTags).toHaveBeenCalledTimes(1);

    showMore();
    await flushPromises();
    apiMock.getGenreTags.mockClear();
    itemId.value = "3";
    await flushPromises();

    expect(apiMock.getGenreTags).toHaveBeenCalledTimes(1);
    expect(apiMock.getGenreTags).toHaveBeenCalledWith(
      expect.objectContaining({ genre_id: 3, limit: 40 }),
    );
  });

  it("unsubscribes and drops a pending reload on dispose", async () => {
    await setup();

    itemUpdate(URI);
    scope.stop();
    await vi.advanceTimersByTimeAsync(RELOAD_DEBOUNCE_MS);

    expect(unsubscribe).toHaveBeenCalledTimes(2);
    expect(apiMock.getGenreTags).not.toHaveBeenCalled();
  });
});
