import StatisticsTopArtistCard from "@/components/statistics/StatisticsTopArtistCard.vue";
import { useStartingItems } from "@/composables/useStartingItems";
import { handlePlayBtnClick } from "@/helpers/media_item_actions";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { topArtist } from "../../fixtures/seasonalWrap";

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
  handlePlayBtnClick: vi.fn(),
}));

it("shows progress on the play button while the artist is starting", async () => {
  const top = topArtist("Bonobo", 12, 90);
  const wrapper = mount(StatisticsTopArtistCard, {
    props: { topArtists: [top], totalPlays: 40, listeningTime: [] },
    global: { plugins: [i18n], stubs: { ChartContainer: true } },
  });
  const button = wrapper.get('[data-slot="button"]');
  await button.trigger("click");
  expect(handlePlayBtnClick).toHaveBeenCalledOnce();
  expect(button.find(".animate-spin").exists()).toBe(false);

  const done = useStartingItems().markStarting([top.item.uri]);
  await nextTick();
  expect(button.attributes("aria-busy")).toBe("true");
  expect(button.find(".animate-spin").exists()).toBe(true);

  done();
  await nextTick();
  expect(button.find(".animate-spin").exists()).toBe(false);
});
