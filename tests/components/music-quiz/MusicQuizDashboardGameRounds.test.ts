import GuessTheSongDashboardRound from "@/components/music-quiz/game-types/guess-the-song/GuessTheSongDashboardRound.vue";
import TriviaDashboardRound from "@/components/music-quiz/game-types/trivia/TriviaDashboardRound.vue";
import type {
  MusicQuizGuessTheSongPublicState,
  MusicQuizGuessTheSongRound,
  MusicQuizTriviaPublicState,
  MusicQuizTriviaRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown[] = []) =>
    values.length ? `${key}:${values.join(",")}` : key,
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
}));

vi.mock("@/helpers/utils", () => ({
  getMediaImageUrl: (url: string) => url,
}));

const baseState = {
  name: "Quiz",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 5,
  suggestion_count: 2,
  answer_duration: 30,
  mode: "venue",
  players: [],
} as const;

const songRound = {
  question: null,
  round_index: 0,
  started_at: 1,
  deadline: 40,
  auto_advance_at: null,
  suggestions: [{ suggestion_id: "one", label: "One" }],
  image_url: "http://example.com/art.jpg",
} satisfies MusicQuizGuessTheSongRound;

function songState(
  phase: "answering" | "reveal",
  currentRound: MusicQuizGuessTheSongRound,
): MusicQuizGuessTheSongPublicState {
  return {
    ...baseState,
    quiz_type: "guess_the_song",
    answer_type: "multiple_choice",
    phase,
    players: [],
    current_round: currentRound,
  };
}

describe("GuessTheSongDashboardRound", () => {
  it("never shows the cover while players are still answering", () => {
    const wrapper = mount(GuessTheSongDashboardRound, {
      props: {
        state: songState("answering", songRound),
        currentRound: songRound,
        answeringPromptKey: "providers.music_quiz.name_that_track",
      },
    });

    expect(wrapper.find("img").exists()).toBe(false);
    expect(
      wrapper.get('[data-testid="music-quiz-dashboard-listening"]').text(),
    ).toBe("providers.music_quiz.name_that_track");
  });

  it("reveals the cover, the answer, how the room did and the fastest player", () => {
    const revealed = {
      ...songRound,
      answer_label: "Song - Artist",
      result: { correct: 2, total: 4 },
      fastest: { name: "Ana", seconds: 1.5 },
    };
    const wrapper = mount(GuessTheSongDashboardRound, {
      props: { state: songState("reveal", revealed), currentRound: revealed },
    });

    expect(wrapper.get("img").attributes("src")).toBe(
      "http://example.com/art.jpg",
    );
    expect(
      wrapper.get('[data-testid="guess-the-song-dashboard-answer"]').text(),
    ).toBe("Song - Artist");
    expect(wrapper.text()).toContain(
      "providers.music_quiz.strip_round_result:2,4",
    );
    expect(wrapper.get('[data-testid="round-fastest"]').text()).toContain(
      "providers.music_quiz.stats_round_fastest:Ana",
    );
  });

  it("holds the cover's place with a placeholder when the track has no art", () => {
    const revealed = { ...songRound, image_url: null, answer_label: "Song" };
    const wrapper = mount(GuessTheSongDashboardRound, {
      props: { state: songState("reveal", revealed), currentRound: revealed },
    });

    expect(
      wrapper
        .find('[data-testid="guess-the-song-dashboard-cover-placeholder"]')
        .exists(),
    ).toBe(true);
  });
});

describe("TriviaDashboardRound", () => {
  const triviaRound = {
    question: "How many strings does a violin have?",
    round_index: 0,
    started_at: 1,
    deadline: 40,
    auto_advance_at: null,
    suggestions: [{ suggestion_id: "four", label: "Four" }],
  } satisfies MusicQuizTriviaRound;

  function triviaState(
    phase: "answering" | "reveal",
    currentRound: MusicQuizTriviaRound,
  ): MusicQuizTriviaPublicState {
    return {
      ...baseState,
      quiz_type: "trivia",
      answer_type: "multiple_choice",
      language: "en",
      play_reveal_audio: false,
      phase,
      players: [],
      current_round: currentRound,
    };
  }

  it("puts the question centre stage while answering", () => {
    const wrapper = mount(TriviaDashboardRound, {
      props: {
        state: triviaState("answering", triviaRound),
        currentRound: triviaRound,
      },
    });

    expect(wrapper.get('[data-testid="trivia-question"]').text()).toBe(
      triviaRound.question,
    );
    expect(wrapper.find('[data-testid="trivia-answer"]').exists()).toBe(false);
  });

  it("follows the question with the answer at the reveal", () => {
    const revealed = { ...triviaRound, answer_label: "Four" };
    const wrapper = mount(TriviaDashboardRound, {
      props: { state: triviaState("reveal", revealed), currentRound: revealed },
    });

    expect(wrapper.get('[data-testid="trivia-answer"]').text()).toBe("Four");
    expect(wrapper.text()).toContain("providers.music_quiz.answer_was");
  });
});
