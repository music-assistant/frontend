import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import EditorialHeroCard from "@/components/discover/EditorialHeroCard.vue";
import { useStartingItems } from "@/composables/useStartingItems";
import { i18n } from "@/plugins/i18n";
import TouchEvents from "@/plugins/touchEvents";
import { mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { album } from "../../fixtures/album";

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
  handleMenuBtnClick: vi.fn(),
  handlePlayBtnClick: vi.fn(),
}));

it("shows progress on the cover of an item that is starting", async () => {
  const item = album();
  const wrapper = mount(EditorialHeroCard, {
    props: { item },
    global: { plugins: [i18n, TouchEvents] },
  });
  expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);

  const done = useStartingItems().markStarting([item.uri]);
  await nextTick();
  expect(wrapper.attributes("aria-busy")).toBe("true");
  expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(true);

  done();
  await nextTick();
  expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);
});
