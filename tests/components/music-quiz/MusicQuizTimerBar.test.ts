import MusicQuizTimerBar from "@/components/music-quiz/MusicQuizTimerBar.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

function mountBar(fraction: number | null) {
  const wrapper = mount(MusicQuizTimerBar, {
    props: { label: "12", fraction },
  });
  return { wrapper, fill: wrapper.get('[role="timer"] > div') };
}

describe("MusicQuizTimerBar", () => {
  it("keeps the time left as the timer's name for screen readers", () => {
    const { wrapper } = mountBar(0.5);

    expect(wrapper.get('[role="timer"]').attributes("aria-label")).toBe("12");
  });

  it.each([
    [1, "0%"],
    [0.4, "60%"],
    [0, "100%"],
    [1.5, "0%"],
    [-1, "100%"],
    [null, "100%"],
  ])("slides the fill out as time runs down (%s)", (fraction, gap) => {
    const { fill } = mountBar(fraction);

    expect(fill.attributes("style")).toContain(`--timer-gap: ${gap}`);
  });

  it("turns red in the last quarter, but not before the deadline is known", () => {
    expect(mountBar(0.26).fill.classes()).toContain("bg-primary");
    expect(mountBar(0.25).fill.classes()).toContain("bg-destructive");
    expect(mountBar(null).fill.classes()).toContain("bg-primary");
  });
});
