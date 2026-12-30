import StatisticsMostPlayed from "@/components/statistics/StatisticsMostPlayed.vue";
import EditorialMediaCard from "@/components/discover/EditorialMediaCard.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import {
  MediaType,
  type StatisticsTopItemResult,
} from "@/plugins/api/interfaces";

const { state } = vi.hoisted(() => ({
  state: {
    connected: { value: true },
    playActionInProgress: { value: false },
  },
}));
vi.mock("@/composables/useMediaPlayState", () => ({
  useMediaPlayState: () => state,
}));
vi.mock("@/components/discover/EditorialMediaCard.vue", () => ({
  default: {
    props: ["item", "disabled", "disablePlayButton", "contextMenuOptions"],
    template: "<div />",
  },
}));

import { itemMapping } from "../../fixtures/itemMapping";

function topEntry(): StatisticsTopItemResult {
  return {
    play_count: 2,
    item: itemMapping({ media_type: MediaType.TRACK, name: "Track" }),
  };
}

describe("StatisticsMostPlayed playback", () => {
  it("passes the same connection and pending-play state as the teaser", async () => {
    state.connected = ref(false);
    state.playActionInProgress = ref(true);
    const wrapper = mount(StatisticsMostPlayed, {
      props: { tracks: [topEntry()] },
    });
    const card = wrapper.findComponent(EditorialMediaCard);
    expect(card.props("disabled")).toBe(true);
    expect(card.props("disablePlayButton")).toBe(true);
    state.connected.value = true;
    state.playActionInProgress.value = false;
    await wrapper.vm.$nextTick();
    expect(card.props("disabled")).toBe(false);
    expect(card.props("disablePlayButton")).toBe(false);
    wrapper.unmount();
  });

  it.each([
    { inOwnStatistics: false as const, expectedOptions: undefined },
    {
      inOwnStatistics: true as const,
      expectedOptions: { inOwnStatistics: true },
    },
  ])(
    "passes contextMenuOptions=$expectedOptions when inOwnStatistics=$inOwnStatistics",
    ({ inOwnStatistics, expectedOptions }) => {
      const wrapper = mount(StatisticsMostPlayed, {
        props: { tracks: [topEntry()], inOwnStatistics },
      });
      const card = wrapper.findComponent(EditorialMediaCard);
      expect(card.props("contextMenuOptions")).toEqual(expectedOptions);
      wrapper.unmount();
    },
  );
});
