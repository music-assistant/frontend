import { getMusicQuizRoundSummary } from "@/helpers/music_quiz_round_result";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, args?: unknown[]) =>
    args === undefined ? key : `${key}:${args.join(",")}`,
}));

const answer = { key: "answer", label: "Answer", correct: true, points: 100 };

describe("getMusicQuizRoundSummary", () => {
  it("sums the main answer and bonus points for a correct answer", () => {
    expect(
      getMusicQuizRoundSummary(
        [answer, { key: "artist", label: "Artist", correct: true, points: 50 }],
        true,
      ),
    ).toEqual({
      outcome: "correct",
      title: "providers.music_quiz.correct",
      detail: "providers.music_quiz.result_points:150",
    });
  });

  it("has no detail for a wrong answer without points", () => {
    expect(
      getMusicQuizRoundSummary(
        [{ ...answer, correct: false, points: 0 }],
        true,
      ),
    ).toEqual({
      outcome: "incorrect",
      title: "providers.music_quiz.result_not_this_time",
      detail: "",
    });
  });

  it("says time's up when the player didn't answer", () => {
    expect(getMusicQuizRoundSummary([], false)).toEqual({
      outcome: "missed",
      title: "providers.music_quiz.result_times_up",
      detail: "providers.music_quiz.result_missed_detail",
    });
  });

  it("returns null while an answer has no result yet", () => {
    expect(getMusicQuizRoundSummary([], true)).toBeNull();
  });
});
