import MusicQuizGameAwards from "@/components/music-quiz/MusicQuizGameAwards.vue";
import MusicQuizLeaderboard from "@/components/music-quiz/MusicQuizLeaderboard.vue";
import MusicQuizPersonalStats from "@/components/music-quiz/MusicQuizPersonalStats.vue";
import MusicQuizPlayerStage from "@/components/music-quiz/MusicQuizPlayerStage.vue";
import MusicQuizPodium from "@/components/music-quiz/MusicQuizPodium.vue";
import MusicQuizPresentStage from "@/components/music-quiz/MusicQuizPresentStage.vue";
import MusicQuizRoundFastest from "@/components/music-quiz/MusicQuizRoundFastest.vue";
import MusicQuizSessionPanels from "@/components/music-quiz/MusicQuizSessionPanels.vue";
import type { MusicQuizGameDefinition } from "@/components/music-quiz/game_types";
import type {
  MusicQuizAward,
  MusicQuizGuessTheSongHostState,
  MusicQuizGuessTheSongPersonalizedState,
  MusicQuizGuessTheSongRound,
  MusicQuizTimelinePersonalizedState,
  MusicQuizTriviaHostState,
} from "@/composables/music-quiz/useMusicQuiz";
import {
  baseRound as musicTimelineRound,
  baseState as musicTimelineState,
} from "./timelinePlayerFixtures";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

const { mockCelebrate } = vi.hoisted(() => ({ mockCelebrate: vi.fn() }));

vi.mock("@/plugins/i18n", () => ({
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
  $t: (key: string, values: unknown[] = []) => {
    const message =
      (
        {
          "providers.music_quiz.game_starts_in": "Game starts in {0}",
          "providers.music_quiz.playback_summary_venue": "Venue · {0}",
          "providers.music_quiz.waiting_for_game_start":
            "Waiting for game to start…",
        } as Record<string, string>
      )[key] ?? key;
    return message.replace("{0}", String(values[0] ?? ""));
  },
}));

vi.mock("@/helpers/utils", () => ({
  copyToClipboard: vi.fn(),
  getMediaImageUrl: (url: string) => url,
}));

vi.mock("@/composables/music-quiz/useMusicQuizCelebration", () => ({
  useMusicQuizCelebration: () => ({
    celebrate: mockCelebrate,
  }),
}));

const gameAdapter = {
  props: {
    state: { type: Object, required: true },
    currentRound: { type: Object, required: true },
    busy: Boolean,
  },
  emits: ["ready"],
  template:
    '<button data-testid="game-adapter" @click="$emit(\'ready\')">Game</button>',
};
const answerAdapter = {
  props: {
    state: { type: Object, required: true },
    currentRound: { type: Object, required: true },
    busy: Boolean,
  },
  emits: ["submit"],
  template:
    "<button data-testid=\"answer-adapter\" @click=\"$emit('submit', { answer_type: 'multiple_choice', suggestion_id: 'one' })\">Answer<slot name=\"leaderboard\" /></button>",
};
const presentBodyAdapter = {
  props: {
    state: { type: Object, required: true },
    currentRound: { type: Object, required: true },
    leaderboardRows: { type: Array, required: true },
  },
  template:
    '<div data-testid="present-body-adapter">{{ leaderboardRows.length }}</div>',
};
const timelineAnswerAdapter = {
  props: {
    state: { type: Object, required: true },
    currentRound: { type: Object, required: true },
    busy: Boolean,
  },
  emits: ["submit"],
  template:
    "<button data-testid=\"timeline-answer-adapter\" @click=\"$emit('submit', { answer_type: 'timeline', action: 'finish' })\">Timeline answer</button>",
};
const leaderboardStub = {
  props: {
    compact: Boolean,
  },
  template:
    "<div data-testid=\"leaderboard\" :data-compact=\"compact ? 'true' : 'false'\" />",
};
const gameDefinition = {
  id: "guess_the_song",
  answerType: "multiple_choice",
  labelKey: "providers.music_quiz.game_type_guess_the_song",
  descriptionKey: "",
  howToPlayDescriptionKey: "",
  icon: { template: "<span />" },
  requiresBackendAvailability: false,
  supportsListenIn: true,
  revealPhaseLabelKey: "",
  adapters: {
    setup: gameAdapter,
    player: gameAdapter,
    host: gameAdapter,
    present: gameAdapter,
  },
} as const;
const gameDefinitionWithPresentBody = {
  ...gameDefinition,
  adapters: {
    ...gameDefinition.adapters,
    presentBody: presentBodyAdapter,
  },
} satisfies MusicQuizGameDefinition<"guess_the_song">;

const currentRound = {
  question: "Which song is playing?",
  round_index: 0,
  started_at: 1,
  deadline: 2,
  auto_advance_at: null,
  suggestions: [{ suggestion_id: "one", label: "One" }],
} satisfies MusicQuizGuessTheSongRound;

const playerState = {
  quiz_type: "guess_the_song",
  answer_type: "multiple_choice",
  phase: "answering",
  name: "Quiz",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 1,
  suggestion_count: 1,
  answer_duration: 30,
  mode: "venue",
  players: [],
  current_round: currentRound,
  you: {
    name: "Player",
    score: 0,
    ready: false,
    active_from_round: 0,
  },
} satisfies MusicQuizGuessTheSongPersonalizedState;

const finishedPlayerState = {
  ...playerState,
  phase: "finished",
  current_round: null,
  you: {
    ...playerState.you,
    stats: {
      rounds_played: 1,
      rounds_correct: 1,
      fastest_seconds: 2.5,
      longest_streak: 1,
    },
  },
} satisfies MusicQuizGuessTheSongPersonalizedState;

const hostState = {
  ...playerState,
  created_at: 1,
  sources: [],
  join_url: "https://example.test/join",
  rounds: [currentRound],
  playback: { mode: "venue", venue_player_id: null, venue_player_name: null },
} satisfies MusicQuizGuessTheSongHostState;
const triviaHostState = {
  ...hostState,
  quiz_type: "trivia",
  name: "Trivia",
  language: "en",
  play_reveal_audio: true,
  rounds: [],
} satisfies MusicQuizTriviaHostState;
const triviaGameDefinition = {
  ...gameDefinition,
  id: "trivia",
  supportsListenIn: false,
} satisfies MusicQuizGameDefinition<"trivia">;

const leaderboardRows = [
  {
    name: "Player",
    score: 10,
    ready: false,
    answered: true,
    active_from_round: 0,
    rank: 1,
    roundScoreLabel: "",
  },
];

describe("Music Quiz shared stages", () => {
  afterEach(() => {
    vi.useRealTimers();
    mockCelebrate.mockReset();
  });

  it("forwards player adapter actions through the shared shell", async () => {
    const wrapper = mount(MusicQuizPlayerStage, {
      props: {
        state: playerState,
        currentRound,
        busy: false,
        leaderboardRows,
        winnerText: "",
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          MusicQuizLeaderboard: true,
          MusicQuizPodium: true,
        },
      },
    });

    await wrapper.get('[data-testid="game-adapter"]').trigger("click");
    await wrapper.get('[data-testid="answer-adapter"]').trigger("click");

    expect(wrapper.emitted("ready")).toEqual([[]]);
    expect(wrapper.emitted("submit-answer")).toEqual([
      [
        {
          answer_type: "multiple_choice",
          suggestion_id: "one",
        },
      ],
    ]);
  });

  it.each([
    { phase: "lobby", hideScores: true },
    { phase: "answering", hideScores: false },
  ] as const)(
    "lists the host's players without scores only in the lobby ($phase)",
    ({ phase, hideScores }) => {
      const wrapper = mount(MusicQuizSessionPanels, {
        props: { state: { ...hostState, phase } },
        global: { mocks: { $t: (key: string) => key } },
      });

      expect(
        wrapper.getComponent(MusicQuizLeaderboard).props("hideScores"),
      ).toBe(hideScores);
    },
  );

  it("names the speaker in the host's lobby only", () => {
    const mountPanels = (phase: "lobby" | "answering") =>
      mount(MusicQuizSessionPanels, {
        props: {
          state: {
            ...hostState,
            phase,
            playback: {
              mode: "venue",
              venue_player_id: "living-room",
              venue_player_name: "Living Room",
            },
          },
        },
        global: { mocks: { $t: (key: string) => key } },
      });

    expect(
      mountPanels("lobby")
        .get('[data-testid="music-quiz-playback-summary"]')
        .text(),
    ).toBe("providers.music_quiz.playback: Venue · Living Room");
    expect(mountPanels("answering").text()).not.toContain("Living Room");
  });

  it("shows the podium, then the server's awards, above the host's final leaderboard", () => {
    const awards = [
      { kind: "streak", names: ["Player"], value: 2 },
    ] satisfies MusicQuizAward[];
    const wrapper = mount(MusicQuizSessionPanels, {
      props: {
        state: {
          ...hostState,
          phase: "finished",
          current_round: null,
          players: [
            {
              name: "Player",
              score: 0,
              ready: false,
              answered: false,
              active_from_round: 0,
            },
          ],
          awards,
        },
      },
      global: {
        mocks: { $t: (key: string) => key },
        stubs: { MusicQuizGameAwards: true, MusicQuizPodium: true },
      },
    });

    const awardsCard = wrapper.getComponent(MusicQuizGameAwards);
    expect(awardsCard.props("awards")).toEqual(awards);
    expect(
      wrapper
        .getComponent(MusicQuizPodium)
        .element.compareDocumentPosition(awardsCard.element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      awardsCard.element.compareDocumentPosition(
        wrapper.getComponent(MusicQuizLeaderboard).element,
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps the compact leaderboard last while answering", () => {
    const wrapper = mount(MusicQuizPlayerStage, {
      props: {
        state: playerState,
        currentRound,
        busy: false,
        leaderboardRows,
        winnerText: "",
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          MusicQuizLeaderboard: leaderboardStub,
          MusicQuizPodium: true,
        },
      },
    });

    const leaderboard = wrapper.get('[data-testid="leaderboard"]');
    expect(leaderboard.attributes("data-compact")).toBe("true");
    expect(wrapper.get("section").element.lastElementChild).toBe(
      leaderboard.element,
    );
  });

  it("keeps the compact leaderboard last during timeline reveal", () => {
    const state = {
      ...musicTimelineState,
      phase: "reveal",
    } satisfies MusicQuizTimelinePersonalizedState;
    const wrapper = mount(MusicQuizPlayerStage, {
      props: {
        state,
        currentRound: musicTimelineRound,
        busy: false,
        leaderboardRows,
        winnerText: "",
        gameComponent: gameAdapter,
        answerComponent: timelineAnswerAdapter,
      },
      global: {
        stubs: {
          MusicQuizLeaderboard: leaderboardStub,
          MusicQuizPodium: true,
        },
      },
    });

    const leaderboard = wrapper.get('[data-testid="leaderboard"]');
    const section = wrapper.get("section");
    expect(section.element.children[0]).toBe(
      wrapper.get('[data-testid="game-adapter"]').element,
    );
    expect(section.element.children[1]).toBe(
      wrapper.get('[data-testid="timeline-answer-adapter"]').element,
    );
    expect(
      wrapper.find('[data-testid="timeline-answer-adapter"]').exists(),
    ).toBe(true);
    expect(leaderboard.attributes("data-compact")).toBe("true");
    expect(section.element.lastElementChild).toBe(leaderboard.element);
  });

  it("keeps the full leaderboard for final player results", () => {
    const state = finishedPlayerState;
    const wrapper = mount(MusicQuizPlayerStage, {
      props: {
        state,
        currentRound: null,
        busy: false,
        leaderboardRows,
        winnerText: "Player wins",
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          MusicQuizLeaderboard: leaderboardStub,
          MusicQuizPersonalStats: true,
          MusicQuizPodium: true,
        },
      },
    });

    expect(
      wrapper.get('[data-testid="leaderboard"]').attributes("data-compact"),
    ).toBe("false");
    expect(wrapper.getComponent(MusicQuizPersonalStats).props("stats")).toEqual(
      finishedPlayerState.you.stats,
    );
  });

  it("leaves out the stats of a player who joined after the last round", () => {
    const state = {
      ...finishedPlayerState,
      you: {
        ...finishedPlayerState.you,
        stats: { ...finishedPlayerState.you.stats, rounds_played: 0 },
      },
    } satisfies MusicQuizGuessTheSongPersonalizedState;
    const wrapper = mount(MusicQuizPlayerStage, {
      props: {
        state,
        currentRound: null,
        busy: false,
        leaderboardRows,
        winnerText: "Player wins",
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          MusicQuizLeaderboard: leaderboardStub,
          MusicQuizPersonalStats: true,
          MusicQuizPodium: true,
        },
      },
    });

    expect(wrapper.findComponent(MusicQuizPersonalStats).exists()).toBe(false);
  });

  it("replaces the player podium while the server prepares a restart", async () => {
    const state = {
      ...finishedPlayerState,
      preparing: true,
    } satisfies MusicQuizGuessTheSongPersonalizedState;
    const wrapper = mount(MusicQuizPlayerStage, {
      props: {
        state,
        currentRound: null,
        busy: false,
        leaderboardRows,
        winnerText: "Player wins",
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          MusicQuizLeaderboard: leaderboardStub,
          MusicQuizPersonalStats: true,
          MusicQuizPodium: true,
        },
      },
    });

    expect(wrapper.find('[data-testid="music-quiz-preparing"]').exists()).toBe(
      true,
    );
    expect(wrapper.findComponent(MusicQuizPodium).exists()).toBe(false);
    expect(wrapper.find('[data-testid="leaderboard"]').exists()).toBe(false);

    await wrapper.setProps({ state: { ...state, preparing: false } });

    expect(wrapper.find('[data-testid="music-quiz-preparing"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-testid="leaderboard"]').exists()).toBe(true);
  });

  it("replaces the present podium while the server prepares a restart", () => {
    const state = {
      ...hostState,
      phase: "finished",
      current_round: null,
      preparing: true,
    } satisfies MusicQuizGuessTheSongHostState;
    const wrapper = mount(MusicQuizPresentStage, {
      props: {
        state,
        game: gameDefinition,
        currentRound: null,
        leaderboardRows,
        winnerText: "Player wins",
        phaseLabel: "Finished",
        roundLabel: "",
        joinLink: "https://example.test/join",
        isConnectionDegraded: false,
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          Button: true,
          MusicQuizConnectionBanners: true,
          MusicQuizLeaderboard: true,
          MusicQuizPodium: true,
          MusicQuizQrCard: true,
        },
      },
    });

    expect(wrapper.find('[data-testid="music-quiz-preparing"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.find('[data-testid="music-quiz-present-finished"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-testid="music-quiz-present-lobby"]').exists(),
    ).toBe(false);
  });

  it("shows joined guests the remaining server time and handles cancellation", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:18Z"));
    const state = {
      ...playerState,
      phase: "lobby",
      current_round: null,
      auto_start_at: new Date("2026-01-01T00:00:30Z").getTime() / 1000,
    } satisfies MusicQuizGuessTheSongPersonalizedState;
    const wrapper = mount(MusicQuizPlayerStage, {
      props: {
        state,
        currentRound: null,
        busy: false,
        leaderboardRows,
        winnerText: "",
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        // MusicQuizYoureIn uses the globally injected $t.
        mocks: { $t: (key: string) => key },
        stubs: {
          MusicQuizLeaderboard: leaderboardStub,
          MusicQuizPodium: true,
        },
      },
    });

    // The countdown sits inside the "You're in!" panel.
    const youreIn = wrapper.get('[data-testid="music-quiz-youre-in"]');
    expect(youreIn.text()).toContain("providers.music_quiz.youre_in");
    expect(youreIn.get('[data-testid="music-quiz-auto-start"]').text()).toBe(
      "Game starts in 12s",
    );
    // Before the game nobody has a rank or a score yet.
    const players = wrapper.get('[data-testid="leaderboard"]');
    expect(players.attributes("title")).toBe("providers.music_quiz.players");
    expect(players.attributes("hide-scores")).toBeDefined();

    vi.advanceTimersByTime(12_000);
    await flushPromises();
    expect(wrapper.get('[data-testid="music-quiz-auto-start"]').text()).toBe(
      "Waiting for game to start…",
    );

    await wrapper.setProps({
      state: {
        ...state,
        auto_start_at: null,
      },
    });
    expect(wrapper.find('[data-testid="music-quiz-auto-start"]').exists()).toBe(
      false,
    );
    expect(wrapper.get('[data-testid="music-quiz-youre-in"]').text()).toContain(
      "providers.music_quiz.waiting_for_start",
    );
    wrapper.unmount();
  });

  it("shows the authoritative countdown in present mode", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const state = {
      ...hostState,
      phase: "lobby",
      current_round: null,
      auto_start_at: Date.now() / 1000 + 9,
    } satisfies MusicQuizGuessTheSongHostState;
    const wrapper = mount(MusicQuizPresentStage, {
      props: {
        state,
        game: gameDefinition,
        currentRound: null,
        leaderboardRows,
        winnerText: "",
        phaseLabel: "Lobby",
        roundLabel: "",
        joinLink: "https://example.test/join",
        isConnectionDegraded: false,
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          Button: true,
          MusicQuizConnectionBanners: true,
          MusicQuizLeaderboard: true,
          MusicQuizPodium: true,
          MusicQuizQrCard: true,
        },
      },
    });

    expect(wrapper.get('[data-testid="music-quiz-auto-start"]').text()).toBe(
      "Game starts in 9s",
    );
    const lobby = wrapper.get('[data-testid="music-quiz-present-lobby"]');
    expect(lobby.classes()).toEqual(
      expect.arrayContaining(["min-h-0", "flex-1", "lg:overflow-y-auto"]),
    );
    expect(lobby.classes()).not.toContain("overflow-y-auto");
    wrapper.unmount();
  });

  it("keeps the shared leaderboard in the present answer slot", () => {
    const wrapper = mount(MusicQuizPresentStage, {
      props: {
        state: hostState,
        game: gameDefinition,
        currentRound,
        leaderboardRows,
        winnerText: "",
        phaseLabel: "Answering",
        roundLabel: "Round 1",
        joinLink: "https://example.test/join",
        isConnectionDegraded: false,
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          Button: true,
          MusicQuizConnectionBanners: true,
          MusicQuizLeaderboard: {
            template: '<div data-testid="leaderboard" />',
          },
          MusicQuizPodium: true,
        },
      },
    });

    expect(wrapper.find('[data-testid="answer-adapter"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="leaderboard"]').exists()).toBe(true);
    const root = wrapper.get('[data-testid="music-quiz-present-stage"]');
    expect(root.classes()).toEqual(
      expect.arrayContaining([
        "min-h-dvh",
        "lg:h-full",
        "lg:min-h-0",
        "lg:overflow-hidden",
      ]),
    );
    expect(root.classes()).not.toContain("overflow-hidden");
    expect(wrapper.get("button-stub").attributes("size")).toBe("sm");
  });

  it("keeps reveal presentation routed through the answer adapter", () => {
    const state = {
      ...hostState,
      phase: "reveal",
    } satisfies MusicQuizGuessTheSongHostState;
    const wrapper = mount(MusicQuizPresentStage, {
      props: {
        state,
        game: gameDefinition,
        currentRound,
        leaderboardRows,
        winnerText: "",
        phaseLabel: "Reveal",
        roundLabel: "Round 1",
        joinLink: "https://example.test/join",
        isConnectionDegraded: false,
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          Button: true,
          MusicQuizConnectionBanners: true,
          MusicQuizLeaderboard: {
            template: '<div data-testid="leaderboard" />',
          },
          MusicQuizPodium: true,
        },
      },
    });

    expect(wrapper.find('[data-testid="game-adapter"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="answer-adapter"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="leaderboard"]').exists()).toBe(true);
  });

  it("names the round's fastest player in present mode at the reveal", () => {
    const props = {
      game: gameDefinition,
      leaderboardRows,
      winnerText: "",
      phaseLabel: "Reveal",
      roundLabel: "Round 1",
      joinLink: "https://example.test/join",
      isConnectionDegraded: false,
      gameComponent: gameAdapter,
      answerComponent: answerAdapter,
    };
    const global = {
      stubs: {
        Button: true,
        MusicQuizConnectionBanners: true,
        MusicQuizRoundFastest: true,
      },
    };
    const fastest = { name: "Player", seconds: 2.5 };
    const revealed = { ...currentRound, fastest };
    const wrapper = mount(MusicQuizPresentStage, {
      props: {
        ...props,
        state: {
          ...hostState,
          phase: "reveal",
          current_round: revealed,
        } satisfies MusicQuizGuessTheSongHostState,
        currentRound: revealed,
      },
      global,
    });

    expect(
      wrapper.getComponent(MusicQuizRoundFastest).props("fastest"),
    ).toEqual(fastest);

    const nobodyCorrect = { ...currentRound, fastest: null };
    const withoutFastest = mount(MusicQuizPresentStage, {
      props: {
        ...props,
        state: {
          ...hostState,
          phase: "reveal",
          current_round: nobodyCorrect,
        } satisfies MusicQuizGuessTheSongHostState,
        currentRound: nobodyCorrect,
      },
      global,
    });
    expect(
      withoutFastest.getComponent(MusicQuizRoundFastest).props("fastest"),
    ).toBeNull();
  });

  it("uses the default present layout for Trivia answering and reveal", () => {
    for (const phase of ["answering", "reveal"] as const) {
      const wrapper = mount(MusicQuizPresentStage, {
        props: {
          state: {
            ...triviaHostState,
            phase,
          },
          game: triviaGameDefinition,
          currentRound,
          leaderboardRows,
          winnerText: "",
          phaseLabel: phase,
          roundLabel: "Round 1",
          joinLink: "https://example.test/join",
          isConnectionDegraded: false,
          gameComponent: gameAdapter,
          answerComponent: answerAdapter,
        },
        global: {
          stubs: {
            Button: true,
            MusicQuizConnectionBanners: true,
            MusicQuizLeaderboard: {
              template: '<div data-testid="leaderboard" />',
            },
            MusicQuizPodium: true,
          },
        },
      });

      expect(
        wrapper.find('[data-testid="present-body-adapter"]').exists(),
      ).toBe(false);
      expect(wrapper.find('[data-testid="game-adapter"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="answer-adapter"]').exists()).toBe(
        true,
      );
      expect(wrapper.find('[data-testid="leaderboard"]').exists()).toBe(true);
      wrapper.unmount();
    }
  });

  it("routes active rounds through an optional game present body", () => {
    const wrapper = mount(MusicQuizPresentStage, {
      props: {
        state: {
          ...hostState,
          phase: "reveal",
        },
        game: gameDefinitionWithPresentBody,
        currentRound,
        leaderboardRows,
        winnerText: "",
        phaseLabel: "Reveal",
        roundLabel: "Round 1",
        joinLink: "https://example.test/join",
        isConnectionDegraded: false,
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          Button: true,
          MusicQuizConnectionBanners: true,
          MusicQuizLeaderboard: true,
          MusicQuizPodium: true,
        },
      },
    });

    expect(wrapper.get('[data-testid="present-body-adapter"]').text()).toBe(
      "1",
    );
    expect(wrapper.find('[data-testid="game-adapter"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="answer-adapter"]').exists()).toBe(false);
  });

  it("keeps the podium in the shared finished presentation", () => {
    const awards = [
      { kind: "most_correct", names: ["Player"], value: 1 },
    ] satisfies MusicQuizAward[];
    const state = {
      ...hostState,
      phase: "finished",
      current_round: null,
      awards,
    } satisfies MusicQuizGuessTheSongHostState;
    const wrapper = mount(MusicQuizPresentStage, {
      props: {
        state,
        game: gameDefinition,
        currentRound: null,
        leaderboardRows,
        winnerText: "Player wins",
        phaseLabel: "Finished",
        roundLabel: "",
        joinLink: "https://example.test/join",
        isConnectionDegraded: false,
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          Button: true,
          MusicQuizConnectionBanners: true,
          MusicQuizGameAwards: true,
        },
      },
    });

    expect(
      wrapper.getComponent(MusicQuizPodium).attributes("aria-hidden"),
    ).toBe("true");
    const leaderboard = wrapper.getComponent(MusicQuizLeaderboard);
    expect(leaderboard.attributes("role")).toBe("region");
    expect(leaderboard.attributes("aria-label")).toBe(
      "providers.music_quiz.leaderboard",
    );
    expect(wrapper.text()).toContain("Player wins");
    expect(wrapper.getComponent(MusicQuizGameAwards).props("awards")).toEqual(
      awards,
    );
    const finished = wrapper.get('[data-testid="music-quiz-present-finished"]');
    expect(finished.classes()).toEqual(
      expect.arrayContaining(["min-h-0", "flex-1", "lg:overflow-y-auto"]),
    );
    expect(finished.classes()).not.toContain("overflow-y-auto");
  });

  it.each([
    { score: 10, celebrations: 1 },
    { score: 0, celebrations: 0 },
  ])(
    "celebrates the present finale only when someone scored (score: $score)",
    ({ score, celebrations }) => {
      const wrapper = mount(MusicQuizPresentStage, {
        props: {
          state: {
            ...hostState,
            phase: "finished",
            current_round: null,
          } satisfies MusicQuizGuessTheSongHostState,
          game: gameDefinition,
          currentRound: null,
          leaderboardRows: [{ ...leaderboardRows[0], score }],
          winnerText: "",
          phaseLabel: "Finished",
          roundLabel: "",
          joinLink: "https://example.test/join",
          isConnectionDegraded: false,
          gameComponent: gameAdapter,
          answerComponent: answerAdapter,
        },
        global: {
          stubs: {
            Button: true,
            MusicQuizConnectionBanners: true,
            MusicQuizGameAwards: true,
          },
        },
      });

      expect(mockCelebrate).toHaveBeenCalledTimes(celebrations);
      wrapper.unmount();
    },
  );

  it("keeps the awards hidden in present mode while a new game is prepared", () => {
    const wrapper = mount(MusicQuizPresentStage, {
      props: {
        state: {
          ...hostState,
          phase: "finished",
          preparing: true,
          current_round: null,
          awards: [{ kind: "streak", names: ["Player"], value: 2 }],
        } satisfies MusicQuizGuessTheSongHostState,
        game: gameDefinition,
        currentRound: null,
        leaderboardRows,
        winnerText: "Player wins",
        phaseLabel: "Finished",
        roundLabel: "",
        joinLink: "https://example.test/join",
        isConnectionDegraded: false,
        gameComponent: gameAdapter,
        answerComponent: answerAdapter,
      },
      global: {
        stubs: {
          Button: true,
          MusicQuizConnectionBanners: true,
          MusicQuizGameAwards: true,
          MusicQuizPreparingState: true,
        },
      },
    });

    expect(wrapper.findComponent(MusicQuizGameAwards).exists()).toBe(false);
  });
});
