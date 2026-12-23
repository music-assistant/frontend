import RcChart from "@/components/room-correction/RcChart.vue";
import RcEarlySound from "@/components/room-correction/RcEarlySound.vue";
import type { RoomFinding } from "@/helpers/about_room";
import { i18n } from "@/plugins/i18n";
import { shallowMount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

function chartOf(findings: RoomFinding[] = []) {
  const wrapper = shallowMount(RcEarlySound, {
    props: {
      earlySound: { FL: { ms: [0, 5, 20, 25], db: [1, -12.5, -63, -70] } },
      seat: false,
      findings,
      openNote: null,
    },
    global: { plugins: [i18n] },
  });
  return wrapper.findComponent(RcChart).props();
}

describe("RcEarlySound", () => {
  it("draws the sound within the graph", () => {
    const chart = chartOf();

    expect(chart.points.map((point) => [point.x, point.values.FL])).toEqual([
      [0, 0],
      [5, -12.5],
      [20, -40],
    ]);
    expect(chart.label).toContain("in your room");
  });

  it("names the echoes to a user who does not see the graph", () => {
    const echo = {
      at: 5,
      channels: ["FL"],
      label: "Echo, 170 cm longer path",
    } as RoomFinding;

    expect(chartOf([echo]).label).toBe(
      "The sound in your room in its first 20 ms, per speaker. Echo, 170 cm longer path",
    );
  });
});
