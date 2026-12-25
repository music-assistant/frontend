import UnplugTagDialog from "@/components/genre/UnplugTagDialog.vue";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { genreTag, genreTagGenre } from "../../fixtures/genreTag";

const { apiMock, toastMock } = vi.hoisted(() => ({
  apiMock: {
    getGenreTags: vi.fn(),
    previewRemoveGenreAlias: vi.fn(),
    getLibraryGenres: vi.fn(),
    mapGenreTag: vi.fn(),
    tagToOwnGenre: vi.fn(),
    ignoreGenreTag: vi.fn(),
  },
  toastMock: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: toastMock }));

enableAutoUnmount(afterEach);

const METAL = genreTagGenre({ genre_id: 2, name: "Metal" });

async function openDialog(initialTargetId: string | null = null) {
  const wrapper = mount(UnplugTagDialog, {
    props: {
      open: true,
      tag: "Heavy",
      genreId: "1",
      genreName: "Rock",
      initialTargetId,
    },
    attachTo: document.body,
    global: { mocks: { $t: (key: string) => key } },
  });
  await flushPromises();
  return wrapper;
}

const choices = () =>
  [...document.querySelectorAll("label[for^='unplug-']")].map((label) =>
    label.getAttribute("for")!.replace("unplug-", ""),
  );
const clickText = async (text: string) => {
  [...document.querySelectorAll("button")]
    .find((b) => b.textContent?.trim() === text)!
    .click();
  await flushPromises();
};
const choose = async (value: string) => {
  document.getElementById(`unplug-${value}`)!.click();
  await flushPromises();
};

describe("UnplugTagDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
    apiMock.getGenreTags.mockResolvedValue({
      items: [genreTag({ tag: "Heavy", genres: [genreTagGenre(), METAL] })],
    });
    apiMock.previewRemoveGenreAlias.mockResolvedValue({
      leaving: { track: 2, album: 0, artist: 0 },
      staying: { track: 0, album: 0, artist: 0 },
    });
    apiMock.getLibraryGenres.mockResolvedValue([]);
  });

  it("starts on keeping the other genres and maps the tag to them", async () => {
    const wrapper = await openDialog();

    expect(choices()).toEqual(["keep", "own", "move", "ignore"]);
    expect(document.body.textContent).toContain("preview_leaving");
    expect(document.body.textContent).not.toContain("preview_staying");
    await clickText("genre_manage.unplug_confirm");

    expect(apiMock.mapGenreTag).toHaveBeenCalledWith("Heavy", [2]);
    expect(wrapper.emitted("done")).toHaveLength(1);
    expect(wrapper.emitted("update:open")).toEqual([[false]]);
  });

  it.each([
    ["own", "tagToOwnGenre"],
    ["ignore", "ignoreGenreTag"],
  ] as const)("runs %s", async (value, method) => {
    await openDialog();

    await choose(value);
    await clickText("genre_manage.unplug_confirm");

    expect(apiMock[method]).toHaveBeenCalledWith("Heavy");
  });

  it("offers no keep option for a tag only this genre has", async () => {
    apiMock.getGenreTags.mockResolvedValue({
      items: [genreTag({ tag: "Heavy" })],
    });

    await openDialog();

    expect(choices()).toEqual(["own", "move", "ignore"]);
  });

  it("moves to the genre the cable was dropped on", async () => {
    await openDialog("5");

    await clickText("genre_manage.unplug_confirm");

    expect(apiMock.mapGenreTag).toHaveBeenCalledWith("Heavy", [5]);
  });

  it("cannot move without a target", async () => {
    await openDialog();

    await choose("move");
    await clickText("genre_manage.unplug_confirm");

    expect(apiMock.mapGenreTag).not.toHaveBeenCalled();
  });

  it("works without a preview and reports a failure", async () => {
    apiMock.previewRemoveGenreAlias.mockRejectedValue(new Error("no"));
    apiMock.mapGenreTag.mockRejectedValue(new Error("no"));
    const wrapper = await openDialog();

    await clickText("genre_manage.unplug_confirm");

    expect(toastMock.error).toHaveBeenCalledWith("genre_manage.unplug_failed");
    expect(wrapper.emitted("done")).toBeUndefined();
  });
});
