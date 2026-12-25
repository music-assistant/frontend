import RemoveGenreDialog from "@/components/genre/RemoveGenreDialog.vue";
import { eventbus } from "@/plugins/eventbus";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { genre } from "../../fixtures/genre";
import { track } from "../../fixtures/track";

const { apiMock, toastMock } = vi.hoisted(() => ({
  apiMock: {
    getGenresForMediaItem: vi.fn(),
    excludeGenreFromItem: vi.fn(),
  },
  toastMock: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/store", () => ({
  store: { dialogActive: false, isTouchscreen: false },
}));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: toastMock }));

const ROCK = genre({ item_id: "1", name: "Rock" });
const POP = genre({ item_id: "2", name: "Pop" });
const FIRST = track({ item_id: "10", provider: "library" });
const SECOND = track({ item_id: "11", provider: "library" });

enableAutoUnmount(afterEach);

async function openDialog() {
  mount(RemoveGenreDialog, {
    attachTo: document.body,
    global: { mocks: { $t: (key: string) => key } },
  });
  eventbus.emit("removeGenreDialog", { items: [FIRST, SECOND] });
  await flushPromises();
}

const button = (selector: string, text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>(selector)].find((b) =>
    b.textContent?.includes(text),
  )!;
const options = () => [
  ...document.querySelectorAll<HTMLElement>("[role='option']"),
];

async function pickGenre(name: string) {
  button("[role='combobox']", "genre_manage.select_genre").click();
  await flushPromises();
  options()
    .find((option) => option.textContent?.includes(name))!
    .click();
  await flushPromises();
}

describe("RemoveGenreDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
    apiMock.getGenresForMediaItem.mockImplementation(
      async (_type: string, id: string) => (id === "10" ? [POP, ROCK] : [ROCK]),
    );
  });

  it("removes the picked genre from the items that carry it", async () => {
    await openDialog();
    expect(button("button", "remove").disabled).toBe(true);

    await pickGenre("Pop");
    button("button", "remove").click();
    await flushPromises();

    expect(apiMock.excludeGenreFromItem.mock.calls).toEqual([
      ["2", FIRST.media_type, "10"],
    ]);
    expect(toastMock.success).toHaveBeenCalled();
  });

  it("lists the most shared genre first", async () => {
    await openDialog();

    button("[role='combobox']", "genre_manage.select_genre").click();
    await flushPromises();

    expect(options().map((o) => o.textContent)).toEqual([
      expect.stringContaining("Rock"),
      expect.stringContaining("Pop"),
    ]);
  });

  it("closes with a message when the genres cannot be loaded", async () => {
    apiMock.getGenresForMediaItem.mockRejectedValue(new Error("offline"));

    await openDialog();

    expect(toastMock.error).toHaveBeenCalledWith(
      "genre_manage.remove_genre_failed",
    );
    expect(document.querySelector("[role='dialog']")).toBeNull();
  });
});
