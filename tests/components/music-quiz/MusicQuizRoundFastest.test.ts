import MusicQuizRoundFastest from "@/components/music-quiz/MusicQuizRoundFastest.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

describe("MusicQuizRoundFastest", () => {
  it("names the fastest player and their answer time", () => {
    const wrapper = mount(MusicQuizRoundFastest, {
      props: { fastest: { name: "Ana", seconds: 2.46 } },
    });

    expect(wrapper.findAll("span").map((part) => part.text())).toEqual([
      "Fastest: Ana",
      "2.5s",
    ]);
  });
});
