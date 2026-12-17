import type { MusicQuizLeaderboardRow } from "@/components/music-quiz/MusicQuizLeaderboard.vue";
import MusicQuizPodium from "@/components/music-quiz/MusicQuizPodium.vue";
import { rankMusicQuizPlayers } from "@/helpers/music_quiz";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

function podiumRows(scores: Record<string, number>): MusicQuizLeaderboardRow[] {
  const players = Object.entries(scores).map(([name, score]) => ({
    name,
    score,
    ready: false,
    answered: true,
    active_from_round: 0,
  }));
  return rankMusicQuizPlayers(players).map((player) => ({
    ...player,
    roundScoreLabel: "",
  }));
}

function mountPodium(scores: Record<string, number>) {
  return mount(MusicQuizPodium, { props: { rows: podiumRows(scores) } });
}

function spotFor(wrapper: ReturnType<typeof mountPodium>, name: string) {
  const spot = wrapper
    .findAll('[data-testid="podium-spot"]')
    .find((candidate) => candidate.text().includes(name));
  if (!spot) throw new Error(`No podium spot for ${name}`);
  return spot;
}

describe("MusicQuizPodium", () => {
  it("crowns every player tied for first with the gold bar", () => {
    const wrapper = mountPodium({ Alice: 300, Bob: 300, Carol: 100 });

    for (const name of ["Alice", "Bob"]) {
      const spot = spotFor(wrapper, name);
      expect(spot.find('[data-testid="podium-crown"]').exists()).toBe(true);
      const bar = spot.get('[data-testid="podium-bar"]');
      expect(bar.classes()).toContain("h-24");
      expect(bar.get("span").classes()).toContain("text-yellow-400");
    }
  });

  it("gives the next score after a tie for first the silver bar", () => {
    const wrapper = mountPodium({ Alice: 300, Bob: 300, Carol: 100 });

    const spot = spotFor(wrapper, "Carol");
    expect(spot.find('[data-testid="podium-crown"]').exists()).toBe(false);
    const bar = spot.get('[data-testid="podium-bar"]');
    expect(bar.classes()).toContain("h-16");
    expect(bar.get("span").classes()).toContain("text-slate-400");
    expect(bar.text()).toBe("2");
  });

  it("renders nothing when nobody scored", () => {
    const wrapper = mountPodium({ Alice: 0, Bob: 0 });

    expect(wrapper.find('[data-testid="podium-spot"]').exists()).toBe(false);
  });
});
