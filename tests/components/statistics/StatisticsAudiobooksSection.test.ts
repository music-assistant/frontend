import StatisticsAudiobooksSection from "@/components/statistics/StatisticsAudiobooksSection.vue";
import type {
  StatisticsData,
  StatisticsSection,
} from "@/composables/useStatistics";
import type {
  StatisticsPeriod,
  StatisticsTimeSeriesPoint,
} from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
}));

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
});

function mountSection(
  period: StatisticsPeriod,
  points: StatisticsTimeSeriesPoint[],
  audiobookListeningTime: StatisticsData["audiobookListeningTime"] = [],
) {
  return mount(StatisticsAudiobooksSection, {
    props: {
      period,
      failed: new Set<StatisticsSection>(),
      data: {
        audiobookListeningOverTime: points,
        audiobookListeningTime,
        podcastListeningTime: [],
        authorListeningTime: [],
        narratorListeningTime: [],
      } as unknown as StatisticsData,
    },
    global: {
      stubs: {
        // charts draw with Unovis, which needs a real layout engine; the stub
        // shows the values as the chart's accessible summary does
        StatisticsPlaysChart: {
          props: ["data", "formatValue"],
          template: `<p data-testid="chart">{{
            data.map((datum) => datum.label + ": " + formatValue(datum.plays)).join(", ")
          }}</p>`,
        },
      },
    },
  });
}

describe("StatisticsAudiobooksSection", () => {
  it.each([
    {
      period: "week",
      points: [
        { timestamp: "2026-10-13", value: 120 },
        { timestamp: "2026-10-14", value: 5400 },
      ],
      summary: "Tuesday 13 October: 2 min, Wednesday 14 October: 1 h 30 min",
    },
    {
      period: "all_time",
      points: [{ timestamp: "2026-10", value: 7200 }],
      summary: "October 2026: 2 h 0 min",
    },
  ] as const)(
    "charts the listening time of each $period bucket with its unit",
    ({ period, points, summary }) => {
      const wrapper = mountSection(period, [...points]);

      expect(wrapper.get('[data-testid="chart"]').text()).toBe(summary);
    },
  );

  it("shows only listening time of a minute or more", () => {
    expect(
      mountSection("week", [{ timestamp: "2026-10-13", value: 20 }]).html(),
    ).toBe("<!--v-if-->");

    const wrapper = mountSection(
      "week",
      [{ timestamp: "2026-10-13", value: 600 }],
      [
        { name: "Dune", minutes: 9.8 },
        { name: "Preview", minutes: 0.2 },
      ],
    );
    expect(wrapper.text()).toContain("Dune10 min");
    expect(wrapper.text()).not.toContain("Preview");
  });
});
