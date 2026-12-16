import type {
  MusicQuizCurrentRound,
  MusicQuizSupportedPublicState,
} from "@/composables/music-quiz/useMusicQuiz";
import { useMusicQuizDashboardClock } from "@/composables/music-quiz/useMusicQuizDashboardClock";
import { effectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/composables/useServerTime", () => ({
  serverNow: () => Date.now() / 1000,
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown[] = []) =>
    values.length ? `${key}:${values.join(",")}` : key,
}));

const ROUND_COUNT = 10;
const ANSWER_DURATION = 40;
const REVEAL_SECONDS = 8;

function now() {
  return Date.now() / 1000;
}

function createClock(
  phase: "answering" | "reveal",
  round: { round_index?: number; auto_advance_at?: number | null } = {},
) {
  const currentRound = {
    round_index: 2,
    started_at: now(),
    deadline: now() + ANSWER_DURATION,
    auto_advance_at: null,
    question: null,
    suggestions: [],
    ...round,
  } as MusicQuizCurrentRound;
  const state = {
    phase,
    round_count: ROUND_COUNT,
    answer_duration: ANSWER_DURATION,
    current_round: currentRound,
  } as MusicQuizSupportedPublicState;
  const scope = effectScope();
  const dashboard = scope.run(() =>
    useMusicQuizDashboardClock(state, currentRound),
  )!;
  return { dashboard, scope };
}

describe("useMusicQuizDashboardClock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts the answer time down and turns urgent in its last quarter", () => {
    const { dashboard, scope } = createClock("answering");

    expect(dashboard.clock.value).toEqual({
      value: "40s",
      caption: "providers.music_quiz.dashboard_time_left",
      urgent: false,
    });
    expect(dashboard.answerFraction.value).toBe(1);

    vi.advanceTimersByTime(31_000);

    expect(dashboard.clock.value).toMatchObject({ value: "9s", urgent: true });
    expect(dashboard.isAnswerUrgent.value).toBe(true);
    expect(dashboard.revealCountdownText.value).toBe("");
    scope.stop();
  });

  it("counts down to the next round at the reveal, then waits for it", () => {
    const { dashboard, scope } = createClock("reveal", {
      auto_advance_at: now() + REVEAL_SECONDS,
    });

    expect(dashboard.clock.value).toEqual({
      value: "8s",
      caption: "providers.music_quiz.dashboard_next_round",
    });
    expect(dashboard.revealCountdownText.value).toBe(
      "providers.music_quiz.next_round_in:8s",
    );

    vi.advanceTimersByTime(REVEAL_SECONDS * 1000);

    expect(dashboard.clock.value).toEqual({
      value: "",
      caption: "providers.music_quiz.waiting_for_next",
    });
    expect(dashboard.revealCountdownText.value).toBe(
      "providers.music_quiz.waiting_for_next",
    );
    scope.stop();
  });

  it("announces the final results instead of a next round on the last round", () => {
    const { dashboard, scope } = createClock("reveal", {
      round_index: ROUND_COUNT - 1,
      auto_advance_at: now() + REVEAL_SECONDS,
    });

    expect(dashboard.isFinalRound.value).toBe(true);
    expect(dashboard.clock.value?.caption).toBe(
      "providers.music_quiz.dashboard_final_results",
    );
    expect(dashboard.revealCountdownText.value).toBe(
      "providers.music_quiz.final_results_in:8s",
    );

    vi.advanceTimersByTime(REVEAL_SECONDS * 1000);

    expect(dashboard.clock.value?.caption).toBe(
      "providers.music_quiz.waiting_for_final_results",
    );
    scope.stop();
  });

  it("shows no clock at a reveal the host advances by hand", () => {
    const { dashboard, scope } = createClock("reveal");

    expect(dashboard.clock.value).toBeUndefined();
    expect(dashboard.revealCountdownText.value).toBe("");
    scope.stop();
  });
});
