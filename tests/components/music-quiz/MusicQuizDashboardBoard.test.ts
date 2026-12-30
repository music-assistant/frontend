import MusicQuizDashboardHeader from "@/components/music-quiz/dashboard/MusicQuizDashboardHeader.vue";
import MusicQuizDashboardLeaderboard from "@/components/music-quiz/dashboard/MusicQuizDashboardLeaderboard.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
  $t: (key: string, values: unknown[] = []) =>
    values.length ? `${key}:${values.join(",")}` : key,
}));

vi.mock("@/helpers/qr", () => ({
  renderQrCode: vi.fn().mockResolvedValue(undefined),
}));

describe("MusicQuizDashboardHeader", () => {
  const icon = { template: "<svg />" };

  it("marks played, current and upcoming rounds", () => {
    const wrapper = mount(MusicQuizDashboardHeader, {
      props: {
        icon,
        title: "Quiz",
        phaseLabel: "Answers open",
        progress: { index: 1, count: 4, label: "Round 2 / 4" },
      },
    });

    expect(
      wrapper
        .findAll("ol li")
        .map((segment) => segment.attributes("data-state")),
    ).toEqual(["done", "current", "upcoming", "upcoming"]);
    expect(
      wrapper.get('[data-testid="music-quiz-dashboard-round"]').text(),
    ).toBe("Round 2 / 4");
  });

  it("marks every round played once the quiz is complete", () => {
    const wrapper = mount(MusicQuizDashboardHeader, {
      props: {
        icon,
        title: "Quiz",
        phaseLabel: "Finished",
        progress: { index: 3, count: 4, complete: true, label: "Round 4 / 4" },
      },
    });

    expect(
      wrapper
        .findAll("ol li")
        .map((segment) => segment.attributes("data-state")),
    ).toEqual(["done", "done", "done", "done"]);
  });

  it("shows one bar when the rounds would not fit as segments", () => {
    const wrapper = mount(MusicQuizDashboardHeader, {
      props: {
        icon,
        title: "Quiz",
        phaseLabel: "Answers open",
        progress: { index: 24, count: 100, label: "Round 25 / 100" },
      },
    });

    expect(wrapper.find("ol").exists()).toBe(false);
    const bar = wrapper.get(
      '[data-testid="music-quiz-dashboard-progress-bar"] div',
    );
    expect(bar.attributes("style")).toContain("width: 25%");
  });

  it("shows the clock and the late-join QR only when given", () => {
    const bare = mount(MusicQuizDashboardHeader, {
      props: { icon, title: "Quiz", phaseLabel: "Lobby" },
    });
    expect(
      bare.find('[data-testid="music-quiz-dashboard-clock"]').exists(),
    ).toBe(false);
    expect(
      bare.find('[data-testid="music-quiz-dashboard-late-join"]').exists(),
    ).toBe(false);

    const wrapper = mount(MusicQuizDashboardHeader, {
      props: {
        icon,
        title: "Quiz",
        phaseLabel: "Answers open",
        clock: { value: "4s", caption: "Time left", urgent: true },
        joinLink: "http://ma/join",
      },
    });
    const clock = wrapper.get('[data-testid="music-quiz-dashboard-clock"]');
    expect(clock.text()).toContain("4s");
    expect(clock.get("span").classes()).toContain("text-destructive");
    expect(
      wrapper.get('[data-testid="music-quiz-dashboard-late-join"]').text(),
    ).toContain("providers.music_quiz.dashboard_join_anytime");
  });
});

describe("MusicQuizDashboardLeaderboard", () => {
  const rows = [
    { name: "Ana", rank: 1, score: 400, roundPoints: 300, rankChange: 2 },
    { name: "Ben", rank: 2, score: 200, roundPoints: 0, rankChange: -1 },
    { name: "Cleo", rank: 3, score: 100, roundPoints: 0, rankChange: 0 },
    { name: "Late", rank: 4, score: 0 },
  ];

  function rowParts(wrapper: ReturnType<typeof mount>, index: number) {
    return wrapper.findAll('[data-testid="dashboard-leaderboard-row"]')[index];
  }

  it("shows round points and rank moves, muting what did not change", () => {
    const wrapper = mount(MusicQuizDashboardLeaderboard, {
      props: { rows, roundStats: true },
    });

    expect(rowParts(wrapper, 0).text()).toContain("+300");
    expect(rowParts(wrapper, 0).text()).toContain("▲2");
    expect(rowParts(wrapper, 0).text()).toContain(
      "providers.music_quiz.dashboard_rank_up:2",
    );
    expect(rowParts(wrapper, 1).text()).toContain("▼1");
    expect(rowParts(wrapper, 1).text()).toContain(
      "providers.music_quiz.dashboard_rank_down:1",
    );
    expect(rowParts(wrapper, 2).text()).toContain("–");
    expect(rowParts(wrapper, 2).text()).toContain(
      "providers.music_quiz.dashboard_rank_same",
    );
    // a player who sat the round out gets neither points nor a move
    expect(rowParts(wrapper, 3).text()).not.toContain("+");
    expect(rowParts(wrapper, 3).text()).not.toContain("providers");
  });

  it("sizes each score bar against the leader", () => {
    const wrapper = mount(MusicQuizDashboardLeaderboard, {
      props: { rows, roundStats: true },
    });

    const bar = (index: number) =>
      rowParts(wrapper, index).get('[aria-hidden="true"]').attributes("style");
    expect(bar(0)).toContain("width: 100%");
    expect(bar(1)).toContain("width: 50%");
  });

  it("lists only rank, name and score without round stats", () => {
    const wrapper = mount(MusicQuizDashboardLeaderboard, {
      props: { rows, title: "Other players" },
    });

    expect(wrapper.get("h2").text()).toBe("Other players");
    expect(wrapper.text()).not.toContain("+300");
    expect(wrapper.text()).not.toContain("▲");
  });
});
