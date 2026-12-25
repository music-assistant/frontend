import { useGenreChipMenu } from "@/composables/useGenreChipMenu";
import type { GenreSource, MediaItemType } from "@/plugins/api/interfaces";
import { eventbus, type ContextMenuDialogEvent } from "@/plugins/eventbus";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { artist } from "../fixtures/artist";
import { genre } from "../fixtures/genre";

const mocks = vi.hoisted(() => ({
  exclude: vi.fn(),
  tagsAsIs: vi.fn(),
  hasScope: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({
  api: { excludeGenreFromItem: mocks.exclude },
}));
vi.mock("@/composables/useGenreTagsAsIs", () => ({
  readGenreTagsAsIs: mocks.tagsAsIs,
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: mocks.hasScope },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("vue-sonner", () => ({
  toast: { success: vi.fn(), error: mocks.error },
}));

const ROCK = genre({ item_id: "7", name: "Rock" });
const SOURCES: GenreSource[] = [
  { genre_id: 7, tags: ["Grunge"], is_manual: false, is_derived: false },
];

let menu: ContextMenuDialogEvent;
const onMenu = (evt: ContextMenuDialogEvent) => (menu = evt);
const shownLabels = () =>
  menu.items.filter((item) => !item.hide).map((item) => item.label);

async function openMenu(item: MediaItemType = artist()) {
  const reload = vi.fn().mockResolvedValue(undefined);
  const chip = useGenreChipMenu(() => item, ref(SOURCES), reload);
  await chip.showGenreMenu(new MouseEvent("contextmenu"), ROCK);
  return { ...chip, reload };
}

const run = async (label: string) =>
  menu.items.find((item) => item.label === label)!.action?.();

describe("useGenreChipMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tagsAsIs.mockResolvedValue(false);
    mocks.hasScope.mockReturnValue(true);
    mocks.exclude.mockResolvedValue(undefined);
    eventbus.on("contextmenu", onMenu);
  });
  afterEach(() => eventbus.off("contextmenu", onMenu));

  it("offers to change the aliases a library item gets the genre from", async () => {
    const { unplug, makeOwnGenre } = await openMenu();

    expect(shownLabels()).toEqual([
      "genre_manage.remove_from_item",
      "genre_manage.unplug_from",
      "genre_manage.make_own_genre",
      "genre_manage.open_genre",
    ]);
    await run("genre_manage.unplug_from");
    await run("genre_manage.make_own_genre");
    expect(unplug.value).toEqual({ genre: ROCK, tag: "Grunge" });
    expect(makeOwnGenre.value).toEqual({ genre: ROCK, tag: "Grunge" });
  });

  it("offers no alias actions when the server keeps genres as tagged", async () => {
    mocks.tagsAsIs.mockResolvedValue(true);

    await openMenu();

    expect(shownLabels()).toEqual([
      "genre_manage.remove_from_item",
      "genre_manage.open_genre",
    ]);
  });

  it.each([
    ["a provider item", artist({ provider: "spotify" }), true],
    ["no library scope", artist(), false],
  ])("only opens the genre for %s", async (_name, item, scoped) => {
    mocks.hasScope.mockReturnValue(scoped);

    await openMenu(item);

    expect(shownLabels()).toEqual(["genre_manage.open_genre"]);
  });

  it("reloads after removing the genre, and not after a failure", async () => {
    const { reload } = await openMenu();
    await run("genre_manage.remove_from_item");
    expect(reload).toHaveBeenCalledTimes(1);

    mocks.exclude.mockRejectedValueOnce(new Error("nope"));
    await run("genre_manage.remove_from_item");
    expect(mocks.error).toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
