import {
  getMusicQuizRoundAnnouncement,
  getMusicQuizRoundResultText,
  getMusicQuizRoundSummary,
} from "@/helpers/music_quiz_round_result";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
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

describe("getMusicQuizRoundAnnouncement", () => {
  it("reads only the summary for a single result", () => {
    expect(getMusicQuizRoundAnnouncement([answer], true)).toBe(
      "providers.music_quiz.correct providers.music_quiz.result_points:100",
    );
  });

  it("adds each labelled outcome when the round had bonuses", () => {
    expect(
      getMusicQuizRoundAnnouncement(
        [
          { key: "placement", label: "Placement", correct: false, points: 0 },
          { key: "artist", label: "Artist", correct: true, points: 250 },
        ],
        true,
      ),
    ).toBe(
      "providers.music_quiz.result_not_this_time providers.music_quiz.result_points:250 providers.music_quiz.incorrect Placement +0 providers.music_quiz.correct Artist +250",
    );
  });
});

describe("getMusicQuizRoundResultText", () => {
  it.each([
    [{ correct: 0, total: 4 }, "providers.music_quiz.strip_round_result_none"],
    [{ correct: 4, total: 4 }, "providers.music_quiz.strip_round_result_all"],
    [{ correct: 2, total: 4 }, "providers.music_quiz.strip_round_result:2,4"],
  ])("describes %o", (result, text) => {
    expect(getMusicQuizRoundResultText(result)).toBe(text);
  });
});
