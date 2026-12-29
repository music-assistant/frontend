import SeasonalWrapHeadlineSlide from "@/components/statistics/wrap/SeasonalWrapHeadlineSlide.vue";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { localSeconds, seasonalWrap } from "../../../fixtures/seasonalWrap";

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
});

// September to November, before the fixture's December to February
const previousSummary = (seconds: number) => ({
  ...seasonalWrap().summary,
  period: "2026-09-01",
  period_start: localSeconds(2026, 8, 1),
  period_end: localSeconds(2026, 11, 1),
  total_listening_seconds: seconds,
});

const chip = (seconds?: number) =>
  mount(SeasonalWrapHeadlineSlide, {
    props: {
      wrap: seasonalWrap({
        previous_summary:
          seconds === undefined ? null : previousSummary(seconds),
      }),
      title: "Your Dec to Feb wrap",
    },
  }).find('[data-slot="badge"]');

describe("SeasonalWrapHeadlineSlide comparison", () => {
  it.each([
    {
      seconds: 252_000,
      text: "34% more than Sept to Nov",
      icon: "lucide-trending-up",
    },
    {
      seconds: 384_000,
      text: "12% less than Sept to Nov",
      icon: "lucide-trending-down",
    },
    {
      seconds: 338_000,
      text: "About the same as Sept to Nov",
      icon: undefined,
    },
  ])(
    "reads $text against $seconds seconds before",
    ({ seconds, text, icon }) => {
      const comparison = chip(seconds);

      expect(comparison.text()).toBe(text);
      const svg = comparison.find("svg");
      if (icon) expect(svg.classes()).toContain(icon);
      else expect(svg.exists()).toBe(false);
    },
  );

  it("is left out without the months before or their listening time", () => {
    expect(chip().exists()).toBe(false);
    expect(chip(0).exists()).toBe(false);
  });
});
