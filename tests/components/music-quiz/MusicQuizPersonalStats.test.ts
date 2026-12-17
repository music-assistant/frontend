import MusicQuizPersonalStats from "@/components/music-quiz/MusicQuizPersonalStats.vue";
import type { MusicQuizPlayerStats } from "@/composables/music-quiz/useMusicQuiz";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

const stats: MusicQuizPlayerStats = {
  rounds_played: 5,
  rounds_correct: 3,
  fastest_seconds: 2.46,
  longest_streak: 2,
};

function values(statsProp: MusicQuizPlayerStats) {
  const wrapper = mount(MusicQuizPersonalStats, {
    props: { stats: statsProp },
  });
  return wrapper.findAll("dd").map((dd) => dd.text());
}

describe("MusicQuizPersonalStats", () => {
  it("shows the rounds right and the fastest answer", () => {
    expect(values(stats)).toEqual(["3/5", "2.5s"]);
  });

  it("shows a dash without a correct answer", () => {
    expect(
      values({ ...stats, rounds_correct: 0, fastest_seconds: null }),
    ).toEqual(["0/5", "–No correct answer"]);
  });
});
