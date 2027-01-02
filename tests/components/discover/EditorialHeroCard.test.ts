import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import EditorialHeroCard from "@/components/discover/EditorialHeroCard.vue";
import { useStartingItems } from "@/composables/useStartingItems";
import { i18n } from "@/plugins/i18n";
import TouchEvents from "@/plugins/touchEvents";
import { mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { album } from "../../fixtures/album";

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
  handleMenuBtnClick: vi.fn(),
  handlePlayBtnClick: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

it.each([
  { where: "play button", touch: false },
  { where: "cover of a touch screen", touch: true },
])(
  "shows the progress of an item that is starting on the $where",
  async ({ touch }) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: touch && query === "(hover: none)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const item = album();
    const wrapper = mount(EditorialHeroCard, {
      props: { item },
      global: { plugins: [i18n, TouchEvents] },
    });
    await nextTick();
    expect(wrapper.find(".animate-spin").exists()).toBe(false);

    const done = useStartingItems().markStarting([item.uri]);
    await nextTick();
    expect(wrapper.attributes("aria-busy")).toBe("true");
    expect(
      wrapper.find(".ed-hero__play--starting .animate-spin").exists(),
    ).toBe(true);
    expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(touch);

    done();
    await nextTick();
    expect(wrapper.find(".animate-spin").exists()).toBe(false);
  },
);
