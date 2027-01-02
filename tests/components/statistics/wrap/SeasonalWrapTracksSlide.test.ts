import SeasonalWrapTracksSlide from "@/components/statistics/wrap/SeasonalWrapTracksSlide.vue";
import { useStartingItems } from "@/composables/useStartingItems";
import { handlePlayBtnClick } from "@/helpers/media_item_actions";
import {
  MediaType,
  type StatisticsTopItemResult,
} from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { itemMapping } from "../../../fixtures/itemMapping";
import { seasonalWrap, topTrack } from "../../../fixtures/seasonalWrap";

vi.mock("@/helpers/media_item_actions", () => ({
  handlePlayBtnClick: vi.fn(),
}));

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
});

const by = (...names: string[]) =>
  names.map((name) =>
    itemMapping({ item_id: name, name, media_type: MediaType.ARTIST }),
  );

const track = (
  name: string,
  plays: number,
  artists: string[],
  cover?: string,
): StatisticsTopItemResult => ({
  ...topTrack(name, plays, cover),
  artists: by(...artists),
});

const mountSlide = (topTracks: StatisticsTopItemResult[]) =>
  mount(SeasonalWrapTracksSlide, {
    attachTo: document.body,
    global: { plugins: [i18n] },
    props: {
      wrap: seasonalWrap({ top_tracks: topTracks }),
      title: "Top tracks",
    },
  });

describe("SeasonalWrapTracksSlide", () => {
  it("shows the most played track with its artists, then ranks 2 to 5", () => {
    const wrapper = mountSlide([
      track("22 Memory Lane", 41, ["Joe Satriani"], "memory"),
      track("Élément 115", 37, ["Jazzy Bazz", "Nekfeu"], "element"),
      track(".RAW Spleen", 33, ["Jazzy Bazz"], "raw"),
      track("Arkham Anthem", 30, ["Jazzy Bazz"], "arkham"),
      track("Sablier", 27, ["Jazzy Bazz"], "sablier"),
      track("Opal", 20, ["Bonobo"], "opal"),
    ]);

    expect(wrapper.find("h2").text()).toBe("22 Memory Lane");
    expect(
      wrapper
        .get("h2 + p")
        .findAll("span")
        .map((s) => s.text()),
    ).toEqual(["Joe Satriani", "·", "41 plays"]);
    // the texts of each row: rank, name, artists, play count and its spoken form
    const rows = wrapper.findAll("li").map((row) =>
      row
        .findAll("span")
        .filter((span) => span.element.children.length === 0)
        .map((span) => span.text()),
    );
    expect(rows).toEqual([
      ["2", "Élément 115", "Jazzy Bazz | Nekfeu", "37", "37 plays"],
      ["3", ".RAW Spleen", "Jazzy Bazz", "33", "33 plays"],
      ["4", "Arkham Anthem", "Jazzy Bazz", "30", "30 plays"],
      ["5", "Sablier", "Jazzy Bazz", "27", "27 plays"],
    ]);
  });

  it("leaves the separator out when the track has no artist credits", () => {
    const wrapper = mountSlide([topTrack("Hello", 41, "hello")]);

    expect(wrapper.get("h2 + p").text()).toBe("41 plays");
  });

  it("plays the most played track from its cover", async () => {
    const top = track("22 Memory Lane", 41, ["Joe Satriani"], "memory");
    const wrapper = mountSlide([top]);

    const button = wrapper.get('button[aria-label="Play 22 Memory Lane"]');
    await button.trigger("click");

    expect(handlePlayBtnClick).toHaveBeenCalledWith(
      top.item,
      expect.any(Number),
      expect.any(Number),
    );
  });

  it("shows progress on the play button while the track is starting", async () => {
    const top = track("22 Memory Lane", 41, ["Joe Satriani"]);
    const button = mountSlide([top]).get("button");
    const done = useStartingItems().markStarting([top.item.uri]);
    await nextTick();
    expect(button.attributes("aria-busy")).toBe("true");
    expect(button.find(".animate-spin").exists()).toBe(true);

    done();
    await nextTick();
    expect(button.find(".animate-spin").exists()).toBe(false);
  });
});
