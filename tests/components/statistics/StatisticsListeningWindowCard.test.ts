import StatisticsListeningWindowCard from "@/components/statistics/StatisticsListeningWindowCard.vue";
import type { StatisticsHeatmapPoint } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { VisXYContainer } from "@unovis/vue";
import { enableAutoUnmount, shallowMount } from "@vue/test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;
beforeAll(() => {
  i18n.global.locale.value = "en_GB";
});
afterAll(() => {
  i18n.global.locale.value = originalLocale;
});

const mountCard = (
  activity: StatisticsHeatmapPoint[],
  includesOtherUsers = false,
) =>
  shallowMount(StatisticsListeningWindowCard, {
    props: { activity, includesOtherUsers },
    global: {
      renderStubDefaultSlot: true,
      stubs: { StatisticsCard: false },
    },
  });

describe("StatisticsListeningWindowCard", () => {
  it.each([
    {
      includesOtherUsers: false,
      share: "90% of your listening time was between 19:00 and 22:00",
    },
    {
      includesOtherUsers: true,
      share: "90% of the listening time was between 19:00 and 22:00",
    },
  ])("shows minutes per hour and $share", ({ includesOtherUsers, share }) => {
    const wrapper = mountCard(
      [
        { weekday: 0, hour: 8, value: 600 },
        { weekday: 0, hour: 21, value: 3600 },
        { weekday: 6, hour: 21, value: 1800 },
      ],
      includesOtherUsers,
    );

    expect(wrapper.text()).toContain(share);
    expect(wrapper.find('[role="img"]').attributes("aria-label")).toBe(
      "Listening time by hour, highest between 19:00 and 22:00",
    );
    const { data } = wrapper.findComponent(VisXYContainer).props() as {
      data: { minutes: number }[];
    };
    const minutes = data.map((datum) => datum.minutes);
    expect(minutes).toHaveLength(24);
    expect([minutes[8], minutes[20], minutes[21]]).toEqual([10, 0, 90]);
  });

  it("says that no listening time was found", () => {
    expect(mountCard([]).text()).toContain(
      "No listening time was found in this period.",
    );
  });
});
