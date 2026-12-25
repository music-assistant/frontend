import MapTagDialog from "@/components/genre/MapTagDialog.vue";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { MediaType } from "@/plugins/api/interfaces";
import { afterEach, describe, expect, it, vi } from "vitest";
import { genre } from "../../fixtures/genre";

const { getLibraryGenres } = vi.hoisted(() => ({ getLibraryGenres: vi.fn() }));
vi.mock("@/plugins/api", () => ({
  api: { getLibraryGenres },
  default: { getLibraryGenres },
}));
vi.mock("@/plugins/store", () => ({ store: { isTouchscreen: false } }));

enableAutoUnmount(afterEach);

const button = (text: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === text,
  )!;

describe("MapTagDialog", () => {
  it("starts from the current music genres and confirms what is left", async () => {
    getLibraryGenres.mockResolvedValue([
      genre({ item_id: "1", name: "Rock" }),
      genre({ item_id: "2", name: "Metal" }),
      genre({
        item_id: "3",
        name: "Crime",
        content_type: MediaType.PODCAST,
      }),
    ]);
    const wrapper = mount(MapTagDialog, {
      props: {
        open: false,
        tags: ["Heavy"],
        initialGenreIds: ["1", "2", "3"],
        loading: false,
      },
      attachTo: document.body,
      global: { mocks: { $t: (key: string) => key } },
    });
    await wrapper.setProps({ open: true });
    await flushPromises();

    expect(document.body.textContent).toContain("Rock");
    expect(document.body.textContent).not.toContain("Crime");
    document.querySelector<HTMLElement>("[aria-label='remove']")!.click();
    button("genre_manage.map_tag_confirm").click();

    // the podcast genre was never shown, so only the removed one is missing
    expect(wrapper.emitted("confirm")).toEqual([[["2", "3"]]]);
  });
});
