import HintTextDashboardAnswer from "@/components/music-quiz/answer-types/hint-text/HintTextDashboardAnswer.vue";
import MultipleChoiceDashboardAnswer from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceDashboardAnswer.vue";
import MultipleChoiceDashboardReveal from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceDashboardReveal.vue";
import { MUSIC_QUIZ_ANSWER_TYPES } from "@/components/music-quiz/answer_types";
import {
  DEFAULT_MUSIC_QUIZ_GAME_TYPE,
  MUSIC_QUIZ_GAME_TYPES,
  isMusicQuizGameAvailable,
  resolveMusicQuizDefinition,
  supportsMusicQuizListenIn,
} from "@/components/music-quiz/game_types";
import type {
  MusicQuizAnswerType,
  MusicQuizGameAnswerTypeMap,
  MusicQuizGuessTheSongHostState,
  MusicQuizGuessTheSongPersonalizedState,
  MusicQuizGuessTheSongRound,
  MusicQuizTimelineHostState,
  MusicQuizTimelinePersonalizedState,
  MusicQuizTitleRevealHostState,
  MusicQuizTitleRevealPersonalizedState,
  MusicQuizTitleRevealRound,
  MusicQuizTimelineRound,
  MusicQuizSupportedHostState,
  MusicQuizSupportedPersonalizedState,
  MusicQuizSupportedRound,
  MusicQuizTriviaHostState,
  MusicQuizTriviaPersonalizedState,
  MusicQuizTriviaRound,
  MusicQuizType,
} from "@/composables/music-quiz/useMusicQuiz";
import type { MusicAssistantApi } from "@/plugins/api";
import { shallowMount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/MediaItemThumb.vue", () => ({
  default: {
    template: "<div />",
  },
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
  i18n: {
    global: {
      locale: { value: "en" },
    },
  },
}));

vi.mock("@/helpers/utils", () => ({
  copyToClipboard: vi.fn(),
  getImageThumbForItem: () => "",
  getMediaImageUrl: (url: string) => url,
}));

vi.mock("@/plugins/api", () => ({
  default: {
    getItemByUri: vi.fn<MusicAssistantApi["getItemByUri"]>(),
    getTrackLyrics: vi.fn<MusicAssistantApi["getTrackLyrics"]>(),
    search: vi.fn<MusicAssistantApi["search"]>(),
  },
}));

const currentRound = {
  question: "Which song is playing?",
  round_index: 0,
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
  players: [],
  current_round: currentRound,
  you: {
    name: "Player",
    score: 0,
    ready: false,
    active_from_round: 0,
  },
} satisfies MusicQuizGuessTheSongPersonalizedState;

const hostState = {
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
  players: [],
  current_round: currentRound,
  created_at: 1,
  sources: [],
  join_url: "https://example.test/join",
  rounds: [currentRound],
  playback: { mode: "venue", venue_player_id: null, venue_player_name: null },
} satisfies MusicQuizGuessTheSongHostState;

const musicTimelineRound = {
  question: null,
  round_index: 0,
  started_at: 1,
  deadline: Date.now() / 1000 + 30,
  auto_advance_at: null,
  timeline: [
    {
      entry_id: "anchor",
      release_year: 1990,
      title: "Anchor",
      artist: "Artist",
      track_uri: "library://track/anchor",
      image_url: null,
      is_anchor: true,
    },
  ],
  bonus_definitions: [],
} satisfies MusicQuizTimelineRound;

const musicTimelinePlayerState = {
  quiz_type: "music_timeline",
  answer_type: "timeline",
  phase: "answering",
  name: "Music Timeline",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 5,
  answer_duration: 30,
  artist_bonus_mode: "off",
  title_bonus_mode: "off",
  mode: "venue",
  players: [],
  current_round: musicTimelineRound,
  you: {
    name: "Player",
    score: 0,
    ready: false,
    active_from_round: 0,
  },
} satisfies MusicQuizTimelinePersonalizedState;

const musicTimelineHostState = {
  quiz_type: "music_timeline",
  answer_type: "timeline",
  phase: "answering",
  name: "Music Timeline",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 5,
  answer_duration: 30,
  artist_bonus_mode: "off",
  title_bonus_mode: "off",
  mode: "venue",
  players: [],
  current_round: musicTimelineRound,
  created_at: 1,
  sources: [],
  join_url: "https://example.test/join",
  rounds: [],
  playback: { mode: "venue", venue_player_id: null, venue_player_name: null },
} satisfies MusicQuizTimelineHostState;

const triviaRound = {
  question: "Which artist released this album?",
  round_index: 0,
  started_at: 1,
  deadline: Date.now() / 1000 + 30,
  auto_advance_at: null,
  suggestions: [
    { suggestion_id: "one", label: "Artist One" },
    { suggestion_id: "two", label: "Artist Two" },
  ],
} satisfies MusicQuizTriviaRound;

const triviaPlayerState = {
  quiz_type: "trivia",
  answer_type: "multiple_choice",
  language: "en",
  play_reveal_audio: true,
  phase: "answering",
  name: "Trivia",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 5,
  suggestion_count: 2,
  answer_duration: 30,
  mode: "venue",
  players: [],
  current_round: triviaRound,
  you: {
    name: "Player",
    score: 0,
    ready: false,
    active_from_round: 0,
  },
} satisfies MusicQuizTriviaPersonalizedState;

const triviaHostState = {
  ...triviaPlayerState,
  created_at: 1,
  sources: [],
  join_url: "https://example.test/join",
  rounds: [],
  playback: { mode: "venue", venue_player_id: null, venue_player_name: null },
} satisfies MusicQuizTriviaHostState;

const titleRevealRound = {
  question: null,
  round_index: 0,
  started_at: 1,
  deadline: Date.now() / 1000 + 30,
  auto_advance_at: null,
  mask: ["H", null, null, " ", null, null, null, null],
  revealed_count: 1,
  hint_count: 4,
  allowed_typos: 1,
  artist_bonus: false,
} satisfies MusicQuizTitleRevealRound;

const titleRevealPlayerState = {
  quiz_type: "title_reveal",
  answer_type: "hint_text",
  hint_speed: "normal",
  typo_tolerance: "normal",
  artist_bonus_mode: "off",
  phase: "answering",
  name: "Title Reveal",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 5,
  answer_duration: 30,
  mode: "venue",
  players: [],
  current_round: titleRevealRound,
  you: {
    name: "Player",
    score: 0,
    ready: false,
    active_from_round: 0,
    guesses: [],
    attempts_left: 30,
    solved: false,
  },
} satisfies MusicQuizTitleRevealPersonalizedState;

const titleRevealHostState = {
  ...titleRevealPlayerState,
  created_at: 1,
  sources: [],
  join_url: "https://example.test/join",
  rounds: [],
  playback: { mode: "venue", venue_player_id: null, venue_player_name: null },
} satisfies MusicQuizTitleRevealHostState;

interface GameMountFixture {
  playerState: MusicQuizSupportedPersonalizedState;
  hostState: MusicQuizSupportedHostState;
  currentRound: MusicQuizSupportedRound;
}

const GAME_MOUNT_FIXTURES = {
  guess_the_song: {
    playerState,
    hostState,
    currentRound,
  },
  music_timeline: {
    playerState: musicTimelinePlayerState,
    hostState: musicTimelineHostState,
    currentRound: musicTimelineRound,
  },
  trivia: {
    playerState: triviaPlayerState,
    hostState: triviaHostState,
    currentRound: triviaRound,
  },
  title_reveal: {
    playerState: titleRevealPlayerState,
    hostState: titleRevealHostState,
    currentRound: titleRevealRound,
  },
} satisfies Record<MusicQuizType, GameMountFixture>;

const ANSWER_MOUNT_FIXTURES = {
  multiple_choice: {
    playerState,
    hostState,
    currentRound,
  },
  timeline: {
    playerState: musicTimelinePlayerState,
    hostState: musicTimelineHostState,
    currentRound: musicTimelineRound,
  },
  hint_text: {
    playerState: titleRevealPlayerState,
    hostState: titleRevealHostState,
    currentRound: titleRevealRound,
  },
} satisfies Record<MusicQuizAnswerType, GameMountFixture>;

describe("Music Quiz registries", () => {
  it("contains every game and answer exactly once", () => {
    expect(MUSIC_QUIZ_GAME_TYPES.map((game) => game.id)).toEqual([
      "guess_the_song",
      "music_timeline",
      "trivia",
      "title_reveal",
    ]);
    expect(MUSIC_QUIZ_ANSWER_TYPES.map((answer) => answer.id)).toEqual([
      "multiple_choice",
      "timeline",
      "hint_text",
    ]);
    expect(new Set(MUSIC_QUIZ_GAME_TYPES.map((game) => game.id)).size).toBe(
      MUSIC_QUIZ_GAME_TYPES.length,
    );
    expect(
      new Set(MUSIC_QUIZ_ANSWER_TYPES.map((answer) => answer.id)).size,
    ).toBe(MUSIC_QUIZ_ANSWER_TYPES.length);
    expect(
      MUSIC_QUIZ_GAME_TYPES.some(
        (game) => game.id === DEFAULT_MUSIC_QUIZ_GAME_TYPE,
      ),
    ).toBe(true);
  });

  it("resolves only the declared game and answer pair", () => {
    for (const game of MUSIC_QUIZ_GAME_TYPES) {
      for (const answer of MUSIC_QUIZ_ANSWER_TYPES) {
        const resolved = resolveMusicQuizDefinition(game.id, answer.id);
        expect(!!resolved).toBe(game.answerType === answer.id);
      }
    }

    expect(
      resolveMusicQuizDefinition("future_game", "multiple_choice"),
    ).toBeUndefined();
    expect(
      resolveMusicQuizDefinition("guess_the_song", "timeline"),
    ).toBeUndefined();
  });

  it("keeps the game-to-answer mapping exact", () => {
    const mapping = Object.fromEntries(
      MUSIC_QUIZ_GAME_TYPES.map((game) => [game.id, game.answerType]),
    );
    const expected = {
      guess_the_song: "multiple_choice",
      music_timeline: "timeline",
      trivia: "multiple_choice",
      title_reveal: "hint_text",
    } satisfies MusicQuizGameAnswerTypeMap;

    expect(mapping).toEqual(expected);
    expect(
      supportsMusicQuizListenIn(
        MUSIC_QUIZ_GAME_TYPES.find((game) => game.id === "music_timeline")!,
        musicTimelinePlayerState,
      ),
    ).toBe(true);
    const trivia = MUSIC_QUIZ_GAME_TYPES.find((game) => game.id === "trivia")!;
    expect(supportsMusicQuizListenIn(trivia, triviaPlayerState)).toBe(true);
    expect(
      supportsMusicQuizListenIn(trivia, {
        ...triviaPlayerState,
        play_reveal_audio: false,
      }),
    ).toBe(false);
    expect(supportsMusicQuizListenIn(trivia)).toBe(false);
    expect(
      supportsMusicQuizListenIn(
        MUSIC_QUIZ_GAME_TYPES.find((game) => game.id === "guess_the_song")!,
      ),
    ).toBe(true);
    expect(
      MUSIC_QUIZ_GAME_TYPES.find((game) => game.id === "music_timeline")
        ?.adapters.presentBody,
    ).toBeDefined();
    expect(
      MUSIC_QUIZ_GAME_TYPES.filter(
        (game) => game.id !== "music_timeline",
      ).every((game) => game.adapters.presentBody === undefined),
    ).toBe(true);
  });

  it("gates only Trivia on backend availability", () => {
    const guess = MUSIC_QUIZ_GAME_TYPES.find(
      (game) => game.id === "guess_the_song",
    );
    const musicTimeline = MUSIC_QUIZ_GAME_TYPES.find(
      (game) => game.id === "music_timeline",
    );
    const trivia = MUSIC_QUIZ_GAME_TYPES.find((game) => game.id === "trivia");

    expect(guess && isMusicQuizGameAvailable(guess, [])).toBe(true);
    expect(musicTimeline && isMusicQuizGameAvailable(musicTimeline, [])).toBe(
      true,
    );
    expect(trivia && isMusicQuizGameAvailable(trivia, [])).toBe(false);
    expect(trivia && isMusicQuizGameAvailable(trivia, ["trivia"])).toBe(true);
  });

  it("gives each answer type its TV dashboard adapters", () => {
    const adapters = Object.fromEntries(
      MUSIC_QUIZ_ANSWER_TYPES.map(({ id, adapters }) => [
        id,
        {
          dashboard: adapters.dashboard,
          dashboardReveal: adapters.dashboardReveal,
        },
      ]),
    );

    expect(adapters).toEqual({
      multiple_choice: {
        dashboard: MultipleChoiceDashboardAnswer,
        dashboardReveal: MultipleChoiceDashboardReveal,
      },
      timeline: { dashboard: undefined, dashboardReveal: undefined },
      hint_text: {
        dashboard: HintTextDashboardAnswer,
        dashboardReveal: undefined,
      },
    });
  });

  it("declares an answering prompt only where the game renders none itself", () => {
    const prompts = Object.fromEntries(
      MUSIC_QUIZ_GAME_TYPES.map((game) => [game.id, game.answeringPromptKey]),
    );

    expect(prompts).toEqual({
      guess_the_song: "providers.music_quiz.name_that_track",
      music_timeline: undefined,
      trivia: undefined,
      title_reveal: "providers.music_quiz.name_that_track",
    });
  });

  it.each(MUSIC_QUIZ_GAME_TYPES)("mounts every $id game adapter", (game) => {
    const fixture = GAME_MOUNT_FIXTURES[game.id];
    const wrappers = [
      shallowMount(game.adapters.setup, {
        props: { busy: false, includeSimilarMusic: false },
      }),
      shallowMount(game.adapters.player, {
        props: {
          state: fixture.playerState,
          currentRound: fixture.currentRound,
          busy: false,
        },
      }),
      shallowMount(game.adapters.host, {
        props: {
          state: fixture.hostState,
          currentRound: fixture.currentRound,
        },
      }),
      shallowMount(game.adapters.present, {
        props: {
          state: fixture.hostState,
          currentRound: fixture.currentRound,
        },
      }),
    ];

    expect(wrappers.every((wrapper) => wrapper.exists())).toBe(true);
    wrappers.forEach((wrapper) => wrapper.unmount());
  });

  it.each(MUSIC_QUIZ_ANSWER_TYPES)(
    "mounts every $id answer adapter",
    (answer) => {
      const fixture = ANSWER_MOUNT_FIXTURES[answer.id];
      const wrappers = [
        shallowMount(answer.adapters.player, {
          props: {
            state: fixture.playerState,
            currentRound: fixture.currentRound,
            busy: false,
          },
        }),
        shallowMount(answer.adapters.host, {
          props: {
            state: fixture.hostState,
            currentRound: fixture.currentRound,
          },
          slots: { leaderboard: "<div>Leaderboard</div>" },
        }),
        shallowMount(answer.adapters.present, {
          props: {
            state: fixture.hostState,
            currentRound: fixture.currentRound,
          },
          slots: { leaderboard: "<div>Leaderboard</div>" },
        }),
      ];

      expect(wrappers.every((wrapper) => wrapper.exists())).toBe(true);
      wrappers.forEach((wrapper) => wrapper.unmount());
    },
  );
});
