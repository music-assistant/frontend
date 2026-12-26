import RcProgress from "@/components/room-correction/RcProgress.vue";
import type { RoomCorrectionProgress } from "@/composables/room-correction/types";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

const label = (stage: string) =>
  mount(RcProgress, {
    props: {
      progress: {
        stage,
        fraction: 0.5,
        seconds_left: null,
      } as RoomCorrectionProgress,
    },
    global: { plugins: [i18n] },
  })
    .find("span")
    .text();

describe("RcProgress", () => {
  it("names the stage the server works on", () => {
    expect(label("combining")).toBe("Combining the spots");
  });

  it("announces the stage without the time that counts down", () => {
    const wrapper = mount(RcProgress, {
      props: {
        progress: {
          stage: "combining",
          fraction: 0.5,
          seconds_left: 12,
        } as RoomCorrectionProgress,
      },
      global: { plugins: [i18n] },
    });

    expect(wrapper.text()).toContain("About 12 s left");
    expect(wrapper.find("[aria-live]").text()).toBe("Combining the spots");
  });

  it("shows a general text for a stage this client does not know", () => {
    expect(label("warming_up")).toBe("Working");
  });
});
