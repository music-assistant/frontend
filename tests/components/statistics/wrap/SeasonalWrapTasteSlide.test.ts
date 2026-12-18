import SeasonalWrapTasteSlide from "@/components/statistics/wrap/SeasonalWrapTasteSlide.vue";
import type { StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { seasonalWrap, topArtist } from "../../../fixtures/seasonalWrap";

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
});

const mountSlide = (overrides: Partial<StatisticsSeasonalWrap> = {}) =>
  mount(SeasonalWrapTasteSlide, {
    props: { wrap: seasonalWrap(overrides), title: "Your taste" },
  });

const discovered = (wrapper: ReturnType<typeof mountSlide>) =>
  wrapper.find('[data-slot="badge"]');

describe("SeasonalWrapTasteSlide", () => {
  it("shows the top genre with its share and the split, the rest summed as Other", () => {
    const wrapper = mountSlide();

    expect(wrapper.find("h2").text()).toBe("Techno");
    expect(wrapper.findAll("h2")).toHaveLength(1);
    expect(wrapper.text()).toContain("43% of your plays with a genre");
    const legend = wrapper.findAll("li").map((entry) =>
      entry
        .findAll("span")
        .map((span) => span.text())
        .filter(Boolean),
    );
    expect(legend).toEqual([
      ["Techno", "43%"],
      ["House", "24%"],
      ["Ambient", "13%"],
      ["Jazz", "9%"],
      ["Other", "11%"],
    ]);
    expect(
      wrapper.find('[aria-label^="Genres"]').attributes("aria-label"),
    ).toBe("Genres: Techno 43%, House 24%, Ambient 13%, Jazz 9%, Other 11%");
  });

  it("charts the release years in time order with the top decade highlighted", () => {
    const wrapper = mountSlide();

    expect(wrapper.text()).toContain("Mostly the 2020s");
    const chart = wrapper.find('[aria-label^="Plays by decade"]');
    expect(
      chart.findAll(":scope > div").map((column) => column.text()),
    ).toEqual(["1980s", "1990s", "2010s", "2020s"]);
    expect(
      chart
        .findAll(":scope > div")
        .map((column) => column.find("[data-highlighted]").exists()),
    ).toEqual([false, false, false, true]);
  });

  it("leaves the release years out when no decade is known", () => {
    const wrapper = mountSlide({ decades: [] });

    expect(wrapper.text()).not.toContain("Release years");
    expect(wrapper.find('[aria-label^="Plays by decade"]').exists()).toBe(
      false,
    );
  });

  it("leads with the release years when no play has a genre", () => {
    const wrapper = mountSlide({ genres: [] });

    expect(wrapper.find("h2").text()).toBe("Mostly the 2020s");
    expect(wrapper.findAll("h2")).toHaveLength(1);
    expect(wrapper.find('[aria-label^="Genres"]').exists()).toBe(false);
    expect(wrapper.find('[aria-label^="Plays by decade"]').exists()).toBe(true);
  });

  it("names the new artists, led by the top one", () => {
    const wrapper = mountSlide({
      new_artists: 61,
      top_new_artist: topArtist("Laylow", 97, 321, "laylow"),
    });

    expect(discovered(wrapper).text()).toBe("61 new artists, led by Laylow");
    expect(discovered(wrapper).find("img").attributes("src")).toBe(
      "https://img.example/laylow.jpg",
    );
  });

  it("names a single new artist", () => {
    const wrapper = mountSlide({
      new_artists: 1,
      top_new_artist: topArtist("Laylow", 97, 321),
    });

    expect(discovered(wrapper).text()).toBe("1 new artist: Laylow");
  });

  it.each([
    { new_artists: undefined, top_new_artist: undefined },
    { new_artists: 0, top_new_artist: null },
  ])("shows no new artists when there are $new_artists", (overrides) => {
    expect(discovered(mountSlide(overrides)).exists()).toBe(false);
  });
});
