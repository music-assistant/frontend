import { rankMusicQuizPlayers } from "@/helpers/music_quiz";
import { getMusicQuizRankChanges } from "@/helpers/music_quiz_rank_change";
import { describe, expect, it } from "vitest";

function ranked(scores: Record<string, number>) {
  return rankMusicQuizPlayers(
    Object.entries(scores).map(([name, score]) => ({
      name,
      score,
      ready: false,
      answered: true,
      active_from_round: 0,
    })),
  );
}

describe("getMusicQuizRankChanges", () => {
  it("counts the places each player moved up or down this round", () => {
    // before the round: Bob 500 (1), Alice 400 (2), Carol 100 (3)
    const changes = getMusicQuizRankChanges(
      ranked({ Alice: 900, Bob: 500, Carol: 300 }),
      new Map([
        ["Alice", 500],
        ["Bob", 0],
        ["Carol", 200],
      ]),
    );

    expect(Object.fromEntries(changes)).toEqual({
      Alice: 1,
      Bob: -1,
      Carol: 0,
    });
  });

  it("ranks ties the same way before and after the round", () => {
    // before the round Alice and Bob shared first; Bob now leads alone
    const changes = getMusicQuizRankChanges(
      ranked({ Bob: 400, Alice: 300 }),
      new Map([
        ["Alice", 0],
        ["Bob", 100],
      ]),
    );

    expect(Object.fromEntries(changes)).toEqual({ Bob: 0, Alice: -1 });
  });

  it("leaves out players without a score this round", () => {
    const changes = getMusicQuizRankChanges(
      ranked({ Alice: 700, Late: 0 }),
      new Map([["Alice", 200]]),
    );

    expect(Object.fromEntries(changes)).toEqual({ Alice: 0 });
  });

  it("reports no moves while nobody had scored before the round", () => {
    const changes = getMusicQuizRankChanges(
      ranked({ Alice: 200, Bob: 0 }),
      new Map([
        ["Alice", 200],
        ["Bob", 0],
      ]),
    );

    expect(changes.size).toBe(0);
  });
});
