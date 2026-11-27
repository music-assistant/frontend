import RcChart from "@/components/room-correction/RcChart.vue";
import RcRoomResponse from "@/components/room-correction/RcRoomResponse.vue";
import type { RoomFinding } from "@/helpers/about_room";
import { i18n } from "@/plugins/i18n";
import { shallowMount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

const finding = (channels: string[]): RoomFinding => ({
  number: 1,
  chart: "response",
  at: 125,
  channels,
  label: "125 Hz",
  title: "Booming",
  text: "Before",
  titleAfter: "Tamed",
  textAfter: "After",
  status: "corrected",
  corrected: true,
});

function chartOf(after: boolean, channels = ["FR"]) {
  const wrapper = shallowMount(RcRoomResponse, {
    props: {
      room: {
        freq_hz: [20, 50, 129, 1000, 20000],
        channels: {
          FL: { before_db: [0, 0, 4, 0, 0], after_db: [0, 0, 1, 0, 0] },
          FR: { before_db: [0, 0, 12, 0, 0], after_db: [0, 0, 2, 0, 0] },
        },
      },
      seat: true,
      unchanged: [[10, 40]],
      findings: [finding(channels)],
      after,
      openNote: null,
    },
    global: { plugins: [i18n] },
  });
  return wrapper.findComponent(RcChart).props();
}

describe("RcRoomResponse", () => {
  it("puts a finding on the curve of its speaker, at the measured point nearest to it", () => {
    const [before] = chartOf(false).markers;
    const [left] = chartOf(false, ["FL"]).markers;

    expect(before.x).toBe(129);
    expect(before.y - left.y).toBe(8);
    expect(before.title).toBe("Booming");
  });

  it("shows the corrected room and its notes after the correction", () => {
    const chart = chartOf(true);

    const peak = chart.points.find((point) => point.x === 129)!;
    expect(peak.values.FR - peak.values.FL).toBe(1);
    expect(chart.markers[0].title).toBe("Tamed");
  });

  it("shades only the part of an uncorrected range that the graph shows", () => {
    const chart = chartOf(false);

    expect(chart.zones).toEqual([[30, 40]]);
    expect(chart.points[0].x).toBe(50);
  });
});
