import type { MusicQuizDashboardLeaderboardRow } from "@/components/music-quiz/dashboard/MusicQuizDashboardLeaderboard.vue";
import MusicQuizDashboardFinale from "@/components/music-quiz/dashboard/MusicQuizDashboardFinale.vue";
import type { MusicQuizAward } from "@/composables/music-quiz/useMusicQuiz";
import { rankMusicQuizPlayers } from "@/helpers/music_quiz";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { celebrate } = vi.hoisted(() => ({ celebrate: vi.fn() }));

vi.mock("@/composables/music-quiz/useMusicQuizCelebration", () => ({
  useMusicQuizCelebration: () => ({ celebrate }),
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
}));

function finaleRows(
  scores: Record<string, number>,
): MusicQuizDashboardLeaderboardRow[] {
  return rankMusicQuizPlayers(
    Object.entries(scores).map(([name, score]) => ({
      name,
      score,
      ready: false,
      answered: true,
      active_from_round: 0,
    })),
  ).map(({ name, rank, score }) => ({ name, rank, score }));
}

function mountFinale(
  scores: Record<string, number>,
  awards: MusicQuizAward[] = [],
) {
  return mount(MusicQuizDashboardFinale, {
    props: { rows: finaleRows(scores), winnerText: "Ana wins", awards },
  });
}

function revealedNames(wrapper: ReturnType<typeof mountFinale>) {
  return wrapper
    .findAll('[data-testid="podium-spot"]')
    .filter((spot) => spot.attributes("data-revealed") === "true")
    .map((spot) => spot.text().match(/[A-Z][a-z]+/)?.[0]);
}

function stubReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: reduce && query === "(prefers-reduced-motion: reduce)",
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

describe("MusicQuizDashboardFinale", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    celebrate.mockReset();
    stubReducedMotion(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reveals the podium third, second, then first, and celebrates the winner", async () => {
    const wrapper = mountFinale({ Ana: 300, Ben: 200, Cleo: 100, Dan: 50 });

    expect(revealedNames(wrapper)).toEqual([]);
    expect(wrapper.get('[data-testid="dashboard-winner"]').classes()).toContain(
      "opacity-0",
    );

    await vi.advanceTimersByTimeAsync(1200);
    expect(revealedNames(wrapper)).toEqual(["Cleo"]);
    await vi.advanceTimersByTimeAsync(1200);
    expect(revealedNames(wrapper)).toEqual(["Ben", "Cleo"]);
    expect(celebrate).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1200);
    expect(revealedNames(wrapper)).toEqual(["Ana", "Ben", "Cleo"]);
    expect(
      wrapper.get('[data-testid="dashboard-winner"]').classes(),
    ).not.toContain("opacity-0");
    expect(celebrate).toHaveBeenCalledOnce();
    // the players below the podium are listed beside it
    expect(
      wrapper.findAll('[data-testid="dashboard-leaderboard-row"]'),
    ).toHaveLength(1);
  });

  it("reveals players tied for first together, with the same podium height", async () => {
    const wrapper = mountFinale({ Ana: 300, Ben: 300, Cleo: 100 });

    await vi.advanceTimersByTimeAsync(1200);
    expect(revealedNames(wrapper)).toEqual(["Cleo"]);
    await vi.advanceTimersByTimeAsync(1200);
    expect(revealedNames(wrapper)).toEqual(["Ana", "Ben", "Cleo"]);

    const bars = wrapper.findAll('[data-testid="podium-bar"]');
    expect(bars[0].classes()).toEqual(bars[1].classes());
    expect(wrapper.findAll('[data-testid="podium-crown"]')).toHaveLength(2);
  });

  it("shows everything at once when the viewer prefers reduced motion", async () => {
    stubReducedMotion(true);
    const wrapper = mountFinale({ Ana: 300, Ben: 200, Cleo: 100 });
    await nextTick();

    expect(revealedNames(wrapper)).toEqual(["Ana", "Ben", "Cleo"]);
    expect(
      wrapper.get('[data-testid="dashboard-winner"]').classes(),
    ).not.toContain("opacity-0");
  });

  it("skips the podium and the confetti when nobody scored, and lists everyone", async () => {
    const wrapper = mountFinale({ Ana: 0, Ben: 0 });
    await vi.runAllTimersAsync();

    expect(wrapper.find('[data-testid="dashboard-podium"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.findAll('[data-testid="dashboard-leaderboard-row"]'),
    ).toHaveLength(2);
    expect(wrapper.get('[data-testid="dashboard-winner"]').text()).toBe(
      "Ana wins",
    );
    expect(celebrate).not.toHaveBeenCalled();
  });

  it("shows the server's awards", () => {
    const wrapper = mountFinale({ Ana: 300 }, [
      { kind: "most_correct", names: ["Ana"], value: 3 },
    ]);

    const awards = wrapper.get('[data-testid="game-awards"]');
    expect(awards.text()).toContain("providers.music_quiz.award_most_correct");
    expect(awards.text()).toContain("Ana");
  });
});
