import MultipleChoiceDashboardAnswer from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceDashboardAnswer.vue";
import MultipleChoiceDashboardReveal from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceDashboardReveal.vue";
import MusicQuizDashboardPlayerRail from "@/components/music-quiz/dashboard/MusicQuizDashboardPlayerRail.vue";
import type {
  MusicQuizGuessTheSongPublicState,
  MusicQuizGuessTheSongRound,
  MusicQuizMultipleChoicePlayer,
} from "@/composables/music-quiz/useMusicQuiz";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown[] = []) =>
    values.length ? `${key}:${values.join(",")}` : key,
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
}));

const round = {
  question: null,
  round_index: 1,
  started_at: 1,
  deadline: 40,
  auto_advance_at: null,
  suggestions: [
    { suggestion_id: "one", label: "One" },
    { suggestion_id: "two", label: "Two" },
  ],
} satisfies MusicQuizGuessTheSongRound;

function player(
  name: string,
  overrides: Partial<MusicQuizMultipleChoicePlayer> = {},
): MusicQuizMultipleChoicePlayer {
  return {
    name,
    score: 0,
    ready: false,
    answered: false,
    active_from_round: 0,
    ...overrides,
  };
}

function state(
  phase: "answering" | "reveal",
  players: MusicQuizMultipleChoicePlayer[],
  currentRound: MusicQuizGuessTheSongRound = round,
): MusicQuizGuessTheSongPublicState {
  return {
    quiz_type: "guess_the_song",
    answer_type: "multiple_choice",
    phase,
    name: "Quiz",
    include_similar_music: false,
    auto_start_at: null,
    round_count: 5,
    suggestion_count: 2,
    answer_duration: 30,
    mode: "venue",
    players,
    current_round: currentRound,
  };
}

describe("MultipleChoiceDashboardAnswer", () => {
  it("lists the options and who answered, leaving out next round's late joiners", () => {
    const wrapper = mount(MultipleChoiceDashboardAnswer, {
      props: {
        state: state("answering", [
          player("Ana", { answered: true }),
          player("Ben"),
          player("Late", { active_from_round: 2 }),
        ]),
        currentRound: round,
      },
    });

    expect(
      wrapper.findAll('[data-testid="dashboard-option"]').map((o) => o.text()),
    ).toEqual(["AOne", "BTwo"]);
    const rail = wrapper.getComponent(MusicQuizDashboardPlayerRail);
    expect(rail.props("players")).toEqual([
      { name: "Ana", done: true },
      { name: "Ben", done: false },
    ]);
    expect(rail.text()).toContain("1 / 2");
    expect(rail.text()).toContain("providers.music_quiz.dashboard_answered");
  });
});

describe("MusicQuizDashboardPlayerRail", () => {
  it("dims who is still answering and folds players past the cap into +N", () => {
    const players = Array.from({ length: 14 }, (_, index) => ({
      name: `P${index}`,
      done: index === 0,
    }));
    const wrapper = mount(MusicQuizDashboardPlayerRail, {
      props: { players, doneLabel: "answered" },
    });

    const chips = wrapper.findAll('[data-testid="dashboard-player-chip"]');
    expect(chips).toHaveLength(12);
    expect(chips[0].attributes("data-done")).toBe("true");
    expect(chips[0].text()).toContain("answered");
    expect(chips[1].attributes("data-done")).toBe("false");
    expect(chips[1].text()).toContain(
      "providers.music_quiz.waiting_for_answer",
    );
    expect(wrapper.text()).toContain("+2");
  });
});

describe("MultipleChoiceDashboardReveal", () => {
  it("marks the right option and shows who picked each one", () => {
    const revealedRound = { ...round, correct_suggestion_id: "two" };
    const wrapper = mount(MultipleChoiceDashboardReveal, {
      props: {
        state: state(
          "reveal",
          [
            player("Ana", { last_answer: { suggestion_id: "two" } }),
            player("Ben", { last_answer: { suggestion_id: "one" } }),
            player("Cleo"),
          ],
          revealedRound,
        ),
        currentRound: revealedRound,
      },
    });

    const [one, two] = wrapper.findAll('[data-testid="dashboard-option"]');
    expect(one.attributes("data-tone")).toBe("wrong");
    expect(one.text()).toContain(
      "providers.music_quiz.dashboard_picked_by:Ben",
    );
    expect(two.attributes("data-tone")).toBe("correct");
    expect(two.text()).toContain("providers.music_quiz.correct");
    expect(two.text()).toContain(
      "providers.music_quiz.dashboard_picked_by:Ana",
    );
  });

  it("folds the pickers of a popular option into +N", () => {
    const revealedRound = { ...round, correct_suggestion_id: "one" };
    const pickers = Array.from({ length: 6 }, (_, index) =>
      player(`P${index}`, { last_answer: { suggestion_id: "one" } }),
    );
    const wrapper = mount(MultipleChoiceDashboardReveal, {
      props: {
        state: state("reveal", pickers, revealedRound),
        currentRound: revealedRound,
      },
    });

    const picks = wrapper.get('[data-testid="dashboard-option-picks"]');
    expect(picks.findAll('[data-slot="avatar"]')).toHaveLength(4);
    expect(picks.text()).toContain("+2");
  });
});
