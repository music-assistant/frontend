import MultipleChoiceHostAnswer from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceHostAnswer.vue";
import MultipleChoicePlayerAnswer from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoicePlayerAnswer.vue";
import MultipleChoicePlayerGrid from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoicePlayerGrid.vue";
import MultipleChoicePresentAnswer from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoicePresentAnswer.vue";
import MultipleChoiceProgress from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceProgress.vue";
import type {
  MusicQuizGuessTheSongHostState,
  MusicQuizGuessTheSongPersonalizedState,
  MusicQuizGuessTheSongRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { mount, shallowMount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

const currentRound = {
  question: "Which song is playing?",
  round_index: 1,
  started_at: 1,
  deadline: Date.now() / 1000 + 30,
  auto_advance_at: null,
  suggestions: [
    { suggestion_id: "one", label: "One" },
    { suggestion_id: "two", label: "Two" },
  ],
} satisfies MusicQuizGuessTheSongRound;

const playerState = {
  quiz_type: "guess_the_song",
  answer_type: "multiple_choice",
  phase: "answering",
  name: "Quiz",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 5,
  suggestion_count: 2,
  answer_duration: 30,
  mode: "venue",
  players: [
    {
      name: "Player",
      score: 0,
      ready: false,
      answered: false,
      active_from_round: 0,
    },
  ],
  current_round: currentRound,
  you: {
    name: "Player",
    score: 0,
    ready: false,
    active_from_round: 0,
  },
} satisfies MusicQuizGuessTheSongPersonalizedState;

describe("multiple-choice adapters", () => {
  it("emits a discriminated submission", () => {
    const wrapper = shallowMount(MultipleChoicePlayerAnswer, {
      props: {
        state: playerState,
        currentRound,
        busy: false,
      },
    });

    wrapper.getComponent(MultipleChoicePlayerGrid).vm.$emit("select", "two");

    expect(wrapper.emitted("submit")).toEqual([
      [
        {
          answer_type: "multiple_choice",
          suggestion_id: "two",
        },
      ],
    ]);
    wrapper.unmount();
  });

  it.each([
    {
      name: "others are still answering",
      otherAnswered: false,
      status: "providers.music_quiz.locked_in_waiting",
    },
    {
      name: "everyone has answered",
      otherAnswered: true,
      status: "providers.music_quiz.locked_in_everyone",
    },
  ])(
    "restores the server-selected answer and locks the grid when $name",
    ({ otherAnswered, status }) => {
      const state = {
        ...playerState,
        players: [
          { ...playerState.players[0], answered: true },
          {
            name: "Other",
            score: 0,
            ready: false,
            answered: otherAnswered,
            active_from_round: 0,
          },
        ],
        you: {
          ...playerState.you,
          answer: {
            suggestion_id: "two",
            answered_at: 10,
          },
        },
      } satisfies MusicQuizGuessTheSongPersonalizedState;

      const wrapper = shallowMount(MultipleChoicePlayerAnswer, {
        props: {
          state,
          currentRound,
          busy: false,
        },
      });
      const grid = wrapper.getComponent(MultipleChoicePlayerGrid);

      expect(grid.props("disabled")).toBe(true);
      expect(grid.props("selectedSuggestionId")).toBe("two");
      expect(wrapper.get('[role="status"]').text()).toBe(status);
      wrapper.unmount();
    },
  );

  it("shows no locked-in line before the player answers", () => {
    const wrapper = shallowMount(MultipleChoicePlayerAnswer, {
      props: {
        state: playerState,
        currentRound,
        busy: false,
      },
    });

    expect(
      wrapper.getComponent(MultipleChoicePlayerGrid).props("disabled"),
    ).toBe(false);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it.each(["answering", "reveal"] as const)(
    "gives a player who joined mid-round nothing to answer in the %s phase",
    (phase) => {
      const state = {
        ...playerState,
        phase,
        you: { ...playerState.you, active_from_round: 2 },
      } satisfies MusicQuizGuessTheSongPersonalizedState;

      const wrapper = shallowMount(MultipleChoicePlayerAnswer, {
        props: {
          state,
          currentRound,
          busy: false,
        },
      });

      expect(wrapper.findComponent(MultipleChoicePlayerGrid).exists()).toBe(
        false,
      );
      expect(wrapper.text()).toContain("providers.music_quiz.waiting_for_next");
      expect(wrapper.text()).not.toContain(
        "providers.music_quiz.no_answer_submitted",
      );
      expect(wrapper.findComponent(MultipleChoiceProgress).exists()).toBe(
        phase === "answering",
      );
      wrapper.unmount();
    },
  );

  it("letters the player's answers and emits the clicked answer's id", async () => {
    const wrapper = mount(MultipleChoicePlayerGrid, {
      props: {
        suggestions: [
          ...currentRound.suggestions,
          { suggestion_id: "three", label: "Three" },
        ],
        disabled: false,
        selectedSuggestionId: null,
      },
    });
    const buttons = wrapper.findAll("button");

    expect(buttons.map((button) => button.text())).toEqual([
      "AOne",
      "BTwo",
      "CThree",
    ]);
    expect(buttons.some((button) => button.find(".sr-only").exists())).toBe(
      false,
    );

    await buttons[1].trigger("click");

    expect(wrapper.emitted("select")).toEqual([["two"]]);
    wrapper.unmount();
  });

  it("marks the player's pick and disables the answers", () => {
    const wrapper = mount(MultipleChoicePlayerGrid, {
      props: {
        suggestions: currentRound.suggestions,
        disabled: true,
        selectedSuggestionId: "two",
      },
    });
    const buttons = wrapper.findAll("button");

    expect(
      buttons.map((button) =>
        button.find(".sr-only").exists() ? button.get(".sr-only").text() : null,
      ),
    ).toEqual([null, "providers.music_quiz.your_answer"]);
    expect(buttons.every((button) => button.element.disabled)).toBe(true);
    expect(buttons[0].find("svg").exists()).toBe(false);
    expect(buttons[1].find("svg").exists()).toBe(true);
    wrapper.unmount();
  });

  it.each([
    {
      name: "a submitted answer",
      answer: {
        suggestion_id: "two",
        answered_at: 10,
        correct: true,
        points: 7,
      },
    },
    { name: "no answer", answer: undefined },
  ])("renders nothing on reveal with $name", ({ answer }) => {
    // The round result banner above the stage says how the answer went.
    const state = {
      ...playerState,
      phase: "reveal",
      you: {
        ...playerState.you,
        answer,
      },
    } satisfies MusicQuizGuessTheSongPersonalizedState;

    const wrapper = shallowMount(MultipleChoicePlayerAnswer, {
      props: {
        state,
        currentRound,
        busy: false,
      },
    });

    expect(wrapper.text()).toBe("");
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("excludes late joiners from player, host, and present progress", () => {
    const players = [
      {
        name: "Active",
        score: 0,
        ready: false,
        answered: true,
        active_from_round: 1,
      },
      {
        name: "Late",
        score: 0,
        ready: false,
        answered: false,
        active_from_round: 2,
      },
    ];
    const personalizedState = {
      ...playerState,
      players,
    } satisfies MusicQuizGuessTheSongPersonalizedState;
    const hostState = {
      ...playerState,
      players,
      created_at: 1,
      sources: [],
      join_url: "https://example.test/join",
      rounds: [currentRound],
      playback: {
        mode: "venue",
        venue_player_id: null,
        venue_player_name: null,
      },
    } satisfies MusicQuizGuessTheSongHostState;

    const wrappers = [
      shallowMount(MultipleChoicePlayerAnswer, {
        props: {
          state: personalizedState,
          currentRound,
          busy: false,
        },
      }),
      shallowMount(MultipleChoiceHostAnswer, {
        props: {
          state: hostState,
          currentRound,
        },
        slots: {
          leaderboard: "<div>Leaderboard</div>",
        },
      }),
      shallowMount(MultipleChoicePresentAnswer, {
        props: {
          state: hostState,
          currentRound,
        },
        slots: {
          leaderboard: "<div>Leaderboard</div>",
        },
      }),
    ];

    for (const [index, wrapper] of wrappers.entries()) {
      const progress = wrapper.getComponent(MultipleChoiceProgress);
      expect(progress.props("statuses")).toEqual([players[0]]);
      expect(progress.props("answeredCount")).toBe(1);
      expect(progress.props("scrollable")).toBe(index === 2);
      if (index === 2) {
        const panels = wrapper.get(
          '[data-testid="multiple-choice-present-panels"]',
        );
        expect(panels.classes()).toEqual(
          expect.arrayContaining([
            "lg:grid",
            "lg:min-h-0",
            "lg:grid-rows-[minmax(7rem,2fr)_minmax(9rem,3fr)]",
            "lg:overflow-hidden",
          ]),
        );
        expect(panels.classes()).not.toContain("overflow-hidden");
      }
      wrapper.unmount();
    }
  });

  it("contains long present progress lists with internal scrolling", () => {
    const wrapper = mount(MultipleChoiceProgress, {
      props: {
        statuses: playerState.players,
        answeredCount: 0,
        scrollable: true,
      },
    });

    expect(wrapper.get('[data-slot="card"]').classes()).toEqual(
      expect.arrayContaining(["min-h-0", "overflow-hidden"]),
    );
    expect(wrapper.get('[data-slot="card-content"]').classes()).toEqual(
      expect.arrayContaining([
        "min-h-0",
        "flex-1",
        "overflow-y-auto",
        "overscroll-contain",
      ]),
    );
  });
});
