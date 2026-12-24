import RcChart from "@/components/room-correction/RcChart.vue";
import { i18n } from "@/plugins/i18n";
import { shallowMount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import type { RoomFinding } from "@/helpers/about_room";

function mountChart() {
  const wrapper = shallowMount(RcChart, {
    props: {
      label: "Level",
      unit: "dB",
      height: 270,
      channels: ["FL", "FR"],
      points: [100, 200, 400].map((x, index) => ({
        x,
        values: { FL: index, FR: -index },
      })),
      xDomain: [30, 20000],
      yDomain: [-10, 10],
      xTicks: [100],
      yTicks: [0],
      formatX: String,
      formatY: String,
      markers: [],
      openNote: null,
    },
    global: { plugins: [i18n] },
  });
  const spoken = () => wrapper.find('[aria-live="polite"]').text();
  return { wrapper, spoken };
}

describe("RcChart", () => {
  it("is a picture with a name to a user who does not see it", () => {
    const { wrapper } = mountChart();

    expect(wrapper.get('[role="img"]').attributes("aria-label")).toBe("Level");
    expect(wrapper.find("[tabindex]").exists()).toBe(false);
  });

  it("tells an opened finding to a user who does not see its note", async () => {
    const { wrapper, spoken } = mountChart();
    await wrapper.setProps({
      markers: [
        {
          finding: { number: 1, status: "Corrected" } as RoomFinding,
          x: 200,
          y: 1,
          title: "A bass note rings at 200 Hz",
          text: "It keeps going for 0.3 s.",
        },
      ],
      openNote: 1,
    });

    expect(spoken()).toBe(
      "A bass note rings at 200 Hz. It keeps going for 0.3 s. Corrected",
    );
  });
});
