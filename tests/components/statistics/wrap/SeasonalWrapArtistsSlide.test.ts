import ArtistIcon from "@/components/icons/ArtistIcon.vue";
import SeasonalWrapArtistsSlide from "@/components/statistics/wrap/SeasonalWrapArtistsSlide.vue";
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
  mount(SeasonalWrapArtistsSlide, {
    global: { plugins: [i18n] },
    props: { wrap: seasonalWrap(overrides), title: "Top artists" },
  });

// the texts of each row: rank, name, listening time, play count and its spoken form
const rows = (wrapper: ReturnType<typeof mountSlide>) =>
  wrapper.findAll("li").map((row) =>
    row
      .findAll("span")
      .filter((span) => span.element.children.length === 0)
      .map((span) => span.text()),
  );

describe("SeasonalWrapArtistsSlide", () => {
  it("shows the number one with its plays and listening time, then ranks 2 to 5", () => {
    const wrapper = mountSlide();

    expect(wrapper.find("h2").text()).toBe("Jazzy Bazz");
    expect(wrapper.text()).toContain("268 plays · 812 min");
    expect(wrapper.find("img").attributes("src")).toBe(
      "https://img.example/jazzy.jpg",
    );
    expect(rows(wrapper)).toEqual([
      ["2", "Joe Satriani", "598 min", "141", "141 plays"],
      ["3", "Nekfeu", "402 min", "118", "118 plays"],
      ["4", "Laylow", "321 min", "97", "97 plays"],
      ["5", "Dire Straits", "396 min", "84", "84 plays"],
    ]);
  });

  it("lists only the artists a short ranking has, with the artist icon for a missing picture", () => {
    const wrapper = mountSlide({
      top_artists: [
        topArtist("Jazzy Bazz", 268, 812, "jazzy"),
        topArtist("Joe Satriani", 141, 598),
      ],
    });

    expect(rows(wrapper)).toEqual([
      ["2", "Joe Satriani", "598 min", "141", "141 plays"],
    ]);
    const row = wrapper.find("li");
    expect(row.find("img").exists()).toBe(false);
    expect(row.findComponent(ArtistIcon).exists()).toBe(true);
  });

  it("leaves the listening time out when the server reports none", () => {
    const wrapper = mountSlide({
      top_artists: [
        {
          ...topArtist("Jazzy Bazz", 268, 812, "jazzy"),
          listening_seconds: null,
        },
        {
          ...topArtist("Joe Satriani", 141, 598),
          listening_seconds: undefined,
        },
      ],
    });

    expect(wrapper.text()).toContain("268 plays");
    expect(wrapper.text()).not.toContain("·");
    expect(rows(wrapper)).toEqual([
      ["2", "Joe Satriani", "", "141", "141 plays"],
    ]);
  });

  it("falls back to the placeholder for a picture that fails to load, until it gets another", async () => {
    const wrapper = mountSlide();
    const placeholder = () =>
      wrapper
        .find("li")
        .find('[data-testid="seasonal-wrap-artwork-placeholder"]')
        .exists();

    await wrapper.find("li img").trigger("error");
    expect(placeholder()).toBe(true);

    const [top, , ...rest] = seasonalWrap().top_artists;
    await wrapper.setProps({
      wrap: seasonalWrap({
        top_artists: [
          top,
          topArtist("Joe Satriani", 141, 598, "joe-2"),
          ...rest,
        ],
      }),
    });
    expect(placeholder()).toBe(false);
    expect(wrapper.find("li img").attributes("src")).toBe(
      "https://img.example/joe-2.jpg",
    );
  });
});
