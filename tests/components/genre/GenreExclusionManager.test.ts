import GenreExclusionManager from "@/components/genre/GenreExclusionManager.vue";
import { api } from "@/plugins/api";
import { MediaType } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { eventbus } from "@/plugins/eventbus";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { genre } from "../../fixtures/genre";

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

enableAutoUnmount(afterEach);
afterEach(() => vi.restoreAllMocks());

it("exposes excluded genres as list items with an accessible menu", async () => {
  vi.spyOn(authManager, "hasScope").mockReturnValue(true);
  vi.spyOn(api, "getGenreExclusionsForItem").mockResolvedValue([
    genre({ name: "Rock" }),
  ]);
  const emit = vi.spyOn(eventbus, "emit");
  const wrapper = mount(GenreExclusionManager, {
    props: { mediaType: MediaType.ARTIST, mediaId: "1" },
    global: {
      mocks: { $t: (key: string) => key },
      directives: { hold: {} },
      stubs: {
        Toolbar: {
          emits: ["title-clicked"],
          template:
            "<button @click=\"$emit('title-clicked')\">Exclusions</button>",
        },
        VList: { template: '<div role="list"><slot /></div>' },
        VDivider: true,
      },
    },
  });
  await flushPromises();
  await wrapper.get("button").trigger("click");

  const row = wrapper.get('[role="list"] > [role="listitem"]');
  expect(row.text()).toContain("Rock");
  await row.get('button[aria-label="more_options: Rock"]').trigger("click");
  expect(emit).toHaveBeenCalledWith(
    "contextmenu",
    expect.objectContaining({ items: expect.any(Array) }),
  );
});
