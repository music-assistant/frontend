import type { MusicQuizSupportedPublicState } from "@/composables/music-quiz/useMusicQuiz";
import { useMusicQuizDashboardStandings } from "@/composables/music-quiz/useMusicQuizDashboardStandings";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
}));

function player(
  name: string,
  score: number,
  options: { points?: number; activeFromRound?: number } = {},
) {
  return {
    name,
    score,
    ready: false,
    answered: options.points !== undefined,
    active_from_round: options.activeFromRound ?? 0,
    ...(options.points !== undefined
      ? { last_answer: { suggestion_id: "one", points: options.points } }
      : {}),
  };
}

function revealState(
  players: ReturnType<typeof player>[],
): MusicQuizSupportedPublicState {
  return {
    quiz_type: "guess_the_song",
    answer_type: "multiple_choice",
    phase: "reveal",
    name: "Friday Quiz",
    include_similar_music: false,
    auto_start_at: null,
    round_count: 10,
    suggestion_count: 4,
    answer_duration: 30,
    mode: "venue",
    players,
    current_round: {
      round_index: 2,
      started_at: 10,
      deadline: 40,
      auto_advance_at: null,
      question: null,
      suggestions: [{ suggestion_id: "one", label: "One" }],
      correct_suggestion_id: "one",
    },
  } as MusicQuizSupportedPublicState;
}

describe("useMusicQuizDashboardStandings", () => {
  it("counts a player who let the round pass as scoring nothing", () => {
    // before the round Ben led on 500; Ana overtakes him while he does not answer
    const { leaderboardRows } = useMusicQuizDashboardStandings(
      revealState([
        player("Ana", 700, { points: 300 }),
        player("Ben", 500),
        player("Late", 0, { activeFromRound: 3 }),
      ]),
    );

    expect(
      leaderboardRows.value.map(({ name, roundPoints, rankChange }) => ({
        name,
        roundPoints,
        rankChange,
      })),
    ).toEqual([
      { name: "Ana", roundPoints: 300, rankChange: 1 },
      { name: "Ben", roundPoints: 0, rankChange: -1 },
      { name: "Late", roundPoints: undefined, rankChange: undefined },
    ]);
  });
});
