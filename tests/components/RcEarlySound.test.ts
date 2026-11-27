import RcChart from "@/components/room-correction/RcChart.vue";
import RcEarlySound from "@/components/room-correction/RcEarlySound.vue";
import { i18n } from "@/plugins/i18n";
import { shallowMount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

describe("RcEarlySound", () => {
  it("draws the sound within the graph", () => {
    const wrapper = shallowMount(RcEarlySound, {
      props: {
        earlySound: { FL: { ms: [0, 5, 20, 25], db: [1, -12.5, -63, -70] } },
        seat: false,
        findings: [],
        openNote: null,
      },
      global: { plugins: [i18n] },
    });
    const chart = wrapper.findComponent(RcChart).props();

    expect(chart.points.map((point) => [point.x, point.values.FL])).toEqual([
      [0, 0],
      [5, -12.5],
      [20, -40],
    ]);
    expect(chart.label).toContain("in your room");
  });
});
