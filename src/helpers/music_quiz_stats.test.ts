import { i18n } from "@/plugins/i18n";
import { describe, expect, it } from "vitest";
import { formatAnswerSeconds, getRoundResultCount } from "./music_quiz_stats";

describe("formatAnswerSeconds", () => {
  it("shows one decimal", () => {
    expect(formatAnswerSeconds(2.14)).toBe("2.1s");
  });

  // Saved languages can look like "en_GB", which Intl rejects.
  it("accepts a language saved with an underscore", () => {
    const saved = i18n.global.locale.value;
    i18n.global.locale.value = "en_GB";
    try {
      expect(formatAnswerSeconds(2.14)).toBe("2.1s");
    } finally {
      i18n.global.locale.value = saved;
    }
  });
});

describe("getRoundResultCount", () => {
  it("counts right answers among the round's players", () => {
    const right = { suggestion_id: "a", correct: true };
    const wrong = { suggestion_id: "b", correct: false };
    const players = [
      { name: "Ava", active_from_round: 0, last_answer: right },
      { name: "Ben", active_from_round: 0, last_answer: wrong },
      { name: "Cy", active_from_round: 0 },
      // Joined during round 2, so not part of it.
      { name: "Dee", active_from_round: 2, last_answer: right },
    ];
    expect(getRoundResultCount(players, 1)).toEqual({ correct: 1, total: 3 });
  });

  it("reads a timeline answer's placement", () => {
    const placement = { previous_entry_id: null, next_entry_id: null };
    const players = [
      {
        name: "Ava",
        active_from_round: 0,
        last_answer: {
          placement: { ...placement, correct: true, points: 100 },
        },
      },
      {
        name: "Ben",
        active_from_round: 0,
        last_answer: { placement: { ...placement, correct: false, points: 0 } },
      },
    ];
    expect(getRoundResultCount(players, 0)).toEqual({ correct: 1, total: 2 });
  });
});
