import {
  getMusicQuizAnswerType,
  type MusicQuizAnswerTypeDefinition,
} from "@/components/music-quiz/answer_types";
import GuessTheSongDashboardRound from "@/components/music-quiz/game-types/guess-the-song/GuessTheSongDashboardRound.vue";
import GuessTheSongHostRound from "@/components/music-quiz/game-types/guess-the-song/GuessTheSongHostRound.vue";
import GuessTheSongPlayerRound from "@/components/music-quiz/game-types/guess-the-song/GuessTheSongPlayerRound.vue";
import GuessTheSongPresentRound from "@/components/music-quiz/game-types/guess-the-song/GuessTheSongPresentRound.vue";
import GuessTheSongSetup from "@/components/music-quiz/game-types/guess-the-song/GuessTheSongSetup.vue";
import MusicTimelineHostRound from "@/components/music-quiz/game-types/music-timeline/MusicTimelineHostRound.vue";
import MusicTimelinePlayerRound from "@/components/music-quiz/game-types/music-timeline/MusicTimelinePlayerRound.vue";
import MusicTimelinePresentBody from "@/components/music-quiz/game-types/music-timeline/MusicTimelinePresentBody.vue";
import MusicTimelinePresentRound from "@/components/music-quiz/game-types/music-timeline/MusicTimelinePresentRound.vue";
import MusicTimelineSetup from "@/components/music-quiz/game-types/music-timeline/MusicTimelineSetup.vue";
import TriviaDashboardRound from "@/components/music-quiz/game-types/trivia/TriviaDashboardRound.vue";
import TriviaHostRound from "@/components/music-quiz/game-types/trivia/TriviaHostRound.vue";
import TriviaPlayerRound from "@/components/music-quiz/game-types/trivia/TriviaPlayerRound.vue";
import TriviaPresentRound from "@/components/music-quiz/game-types/trivia/TriviaPresentRound.vue";
import TriviaSetup from "@/components/music-quiz/game-types/trivia/TriviaSetup.vue";
import TitleRevealSetup from "@/components/music-quiz/game-types/title-reveal/TitleRevealSetup.vue";
import type {
  MusicQuizGameAnswerTypeMap,
  MusicQuizPhase,
  MusicQuizSupportedInfo,
  MusicQuizSupportedPublicState,
  MusicQuizType,
} from "@/composables/music-quiz/useMusicQuiz";
import {
  CalendarClock,
  Disc3,
  TextCursorInput,
  WandSparkles,
} from "@lucide/vue";
import { markRaw, type Component } from "vue";

export const DEFAULT_MUSIC_QUIZ_GAME_TYPE: MusicQuizType = "guess_the_song";

export type MusicQuizCapabilityState =
  MusicQuizSupportedInfo | MusicQuizSupportedPublicState;

export type MusicQuizStateCapability =
  boolean | ((state: MusicQuizCapabilityState) => boolean);

export interface MusicQuizGameDefinition<
  TGame extends MusicQuizType = MusicQuizType,
> {
  id: TGame;
  answerType: MusicQuizGameAnswerTypeMap[TGame];
  labelKey: string;
  descriptionKey: string;
  // player-facing explanation of the game shown on the landing screen
  howToPlayDescriptionKey: string;
  icon: Component;
  requiresBackendAvailability: boolean;
  supportsListenIn: MusicQuizStateCapability;
  usesRevealCountdown?: boolean;
  revealPhaseLabelKey: string;
  // shown by the dashboard while answering, for games whose present adapter
  // renders nothing then (audio-only guessing)
  answeringPromptKey?: string;
  adapters: {
    setup: Component;
    player: Component;
    host: Component;
    present: Component;
    presentBody?: Component;
    // the game's hero on the TV dashboard; games with a presentBody lay out their own
    dashboard?: Component;
  };
}

type MusicQuizGameRegistry = {
  [TGame in MusicQuizType]: MusicQuizGameDefinition<TGame>;
};

const MUSIC_QUIZ_GAME_TYPE_REGISTRY = {
  guess_the_song: {
    id: "guess_the_song",
    answerType: "multiple_choice",
    labelKey: "providers.music_quiz.game_type_guess_the_song",
    descriptionKey: "providers.music_quiz.game_type_guess_the_song_description",
    howToPlayDescriptionKey:
      "providers.music_quiz.how_to_play_guess_the_song_description",
    icon: markRaw(Disc3),
    requiresBackendAvailability: false,
    supportsListenIn: true,
    revealPhaseLabelKey: "providers.music_quiz.phase_enjoy_track",
    answeringPromptKey: "providers.music_quiz.name_that_track",
    adapters: {
      setup: markRaw(GuessTheSongSetup),
      player: markRaw(GuessTheSongPlayerRound),
      host: markRaw(GuessTheSongHostRound),
      present: markRaw(GuessTheSongPresentRound),
      dashboard: markRaw(GuessTheSongDashboardRound),
    },
  },
  music_timeline: {
    id: "music_timeline",
    answerType: "timeline",
    labelKey: "providers.music_quiz.game_type_music_timeline",
    descriptionKey: "providers.music_quiz.game_type_music_timeline_description",
    howToPlayDescriptionKey:
      "providers.music_quiz.music_timeline_listen_description",
    icon: markRaw(CalendarClock),
    requiresBackendAvailability: false,
    supportsListenIn: true,
    revealPhaseLabelKey: "providers.music_quiz.phase_enjoy_track",
    adapters: {
      setup: markRaw(MusicTimelineSetup),
      player: markRaw(MusicTimelinePlayerRound),
      host: markRaw(MusicTimelineHostRound),
      present: markRaw(MusicTimelinePresentRound),
      presentBody: markRaw(MusicTimelinePresentBody),
    },
  },
  trivia: {
    id: "trivia",
    answerType: "multiple_choice",
    labelKey: "providers.music_quiz.game_type_trivia",
    descriptionKey: "providers.music_quiz.game_type_trivia_description",
    howToPlayDescriptionKey:
      "providers.music_quiz.how_to_play_trivia_description",
    icon: markRaw(WandSparkles),
    requiresBackendAvailability: true,
    supportsListenIn: (state) =>
      state.quiz_type === "trivia" && state.play_reveal_audio,
    usesRevealCountdown: true,
    revealPhaseLabelKey: "providers.music_quiz.phase_answer_revealed",
    adapters: {
      setup: markRaw(TriviaSetup),
      player: markRaw(TriviaPlayerRound),
      host: markRaw(TriviaHostRound),
      present: markRaw(TriviaPresentRound),
      dashboard: markRaw(TriviaDashboardRound),
    },
  },
  title_reveal: {
    id: "title_reveal",
    answerType: "hint_text",
    labelKey: "providers.music_quiz.game_type_title_reveal",
    descriptionKey: "providers.music_quiz.game_type_title_reveal_description",
    howToPlayDescriptionKey:
      "providers.music_quiz.how_to_play_title_reveal_description",
    icon: markRaw(TextCursorInput),
    requiresBackendAvailability: false,
    supportsListenIn: true,
    revealPhaseLabelKey: "providers.music_quiz.phase_enjoy_track",
    answeringPromptKey: "providers.music_quiz.name_that_track",
    // the round views only render the reveal, so they are shared with Guess the Song
    adapters: {
      setup: markRaw(TitleRevealSetup),
      player: markRaw(GuessTheSongPlayerRound),
      host: markRaw(GuessTheSongHostRound),
      present: markRaw(GuessTheSongPresentRound),
      dashboard: markRaw(GuessTheSongDashboardRound),
    },
  },
} satisfies MusicQuizGameRegistry;

export const MUSIC_QUIZ_GAME_TYPES: MusicQuizGameDefinition[] = Object.values(
  MUSIC_QUIZ_GAME_TYPE_REGISTRY,
);

export function getMusicQuizGameType(
  id: string,
): MusicQuizGameDefinition | undefined {
  return MUSIC_QUIZ_GAME_TYPES.find((type) => type.id === id);
}

export function isMusicQuizGameAvailable(
  game: MusicQuizGameDefinition,
  availableQuizTypes: string[],
) {
  return (
    !game.requiresBackendAvailability || availableQuizTypes.includes(game.id)
  );
}

export function supportsMusicQuizListenIn(
  game: MusicQuizGameDefinition,
  state?: MusicQuizCapabilityState | null,
) {
  return typeof game.supportsListenIn === "boolean"
    ? game.supportsListenIn
    : state != null && game.supportsListenIn(state);
}

export function getMusicQuizPhaseLabelKey(
  game: MusicQuizGameDefinition,
  phase: MusicQuizPhase,
) {
  if (phase === "lobby")
    return "providers.music_quiz.phase_waiting_for_players";
  if (phase === "answering") return "providers.music_quiz.phase_answers_open";
  if (phase === "reveal") return game.revealPhaseLabelKey;
  return "providers.music_quiz.phase_finished";
}

export interface ResolvedMusicQuizDefinition {
  game: MusicQuizGameDefinition;
  answer: MusicQuizAnswerTypeDefinition;
}

export function resolveMusicQuizDefinition(
  quizType: string,
  answerType: string,
): ResolvedMusicQuizDefinition | undefined {
  const game = getMusicQuizGameType(quizType);
  if (!game || game.answerType !== answerType) return undefined;

  const answer = getMusicQuizAnswerType(answerType);
  return answer ? { game, answer } : undefined;
}
