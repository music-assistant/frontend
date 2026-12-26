import SeasonalWrapListenSlide from "@/components/statistics/wrap/SeasonalWrapListenSlide.vue";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { seasonalWrap } from "../../../fixtures/seasonalWrap";

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
});

const mountSlide = (overrides: Parameters<typeof seasonalWrap>[0] = {}) =>
  mount(SeasonalWrapListenSlide, {
    props: { wrap: seasonalWrap(overrides), title: "When you listen" },
  });

// the label of each column of a chart, and whether it is highlighted
const columns = (chart: ReturnType<ReturnType<typeof mountSlide>["find"]>) =>
  chart
    .findAll(":scope > div")
    .map((column) => [
      column.text(),
      column.find("[data-highlighted]").exists(),
    ]);

describe("SeasonalWrapListenSlide", () => {
  it("names the listener profile from the busiest three hours", () => {
    const wrapper = mountSlide();

    expect(wrapper.find("h2").text()).toBe("Afternoon listener");
    expect(wrapper.text()).toContain(
      "77% of your plays started between 15:00 and 18:00",
    );
  });

  it("charts the plays per three hours and per weekday, with the peaks highlighted", () => {
    const wrapper = mountSlide();
    const [hours, weekdays] = wrapper.findAll('[role="img"]');

    expect(columns(hours)).toEqual([
      ["00", false],
      ["03", false],
      ["06", false],
      ["09", false],
      ["12", false],
      ["15", true],
      ["18", false],
      ["21", false],
    ]);
    expect(hours.attributes("aria-label")).toBe(
      "Plays by time of day, in blocks of three hours: 00:00 0%, 03:00 0%, 06:00 7%, 09:00 0%, 12:00 11%, 15:00 77%, 18:00 0%, 21:00 5%",
    );
    expect(columns(weekdays)).toEqual([
      ["Mon", false],
      ["Tue", false],
      ["Wed", false],
      ["Thu", false],
      ["Fri", false],
      ["Sat", false],
      ["Sun", true],
    ]);
  });

  it("highlights the block with the most plays, even outside the peak window", () => {
    const wrapper = mountSlide({
      listening_activity: [
        { weekday: 0, hour: 15, value: 40 },
        { weekday: 0, hour: 17, value: 100 },
        { weekday: 0, hour: 18, value: 60 },
        { weekday: 0, hour: 19, value: 60 },
      ],
    });

    expect(wrapper.text()).toContain("between 17:00 and 20:00");
    const highlighted = columns(wrapper.find('[role="img"]'))
      .filter(([, isHighlighted]) => isHighlighted)
      .map(([label]) => label);
    expect(highlighted).toEqual(["15"]);
  });

  it("draws no bar for a weekday without plays, while a time block without plays keeps a stub", () => {
    const wrapper = mountSlide();
    const [hours, weekdays] = wrapper.findAll('[role="img"]');
    const bars = (chart: typeof hours) =>
      chart
        .findAll(":scope > div")
        .map((column) => column.find(":scope > div > span").exists());

    expect(bars(hours)).toEqual(Array(8).fill(true));
    // no plays on Tuesday and Thursday
    expect(bars(weekdays)).toEqual([
      true,
      false,
      true,
      false,
      true,
      true,
      true,
    ]);
  });

  it("shows the busiest day, the longest streak, the busiest weekday and the peak hour", () => {
    const wrapper = mountSlide();

    expect(wrapper.text()).toContain(
      "Friday 15 January was your busiest day, with 61 plays.",
    );
    const stats = wrapper
      .findAll("dl > div")
      .map((stat) => [stat.find("dt").text(), stat.find("dd").text()]);
    expect(stats).toEqual([
      ["Longest streak", "23 days"],
      ["Busiest weekday", "Sunday"],
      ["Peak hour", "16:00"],
    ]);
  });
});
