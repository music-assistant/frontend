import { getMusicQuizGameType } from "@/components/music-quiz/game_types";
import MusicQuizGameSettingsSheet from "@/components/music-quiz/MusicQuizGameSettingsSheet.vue";
import type {
  MusicQuizGuessTheSongHostState,
  MusicQuizSupportedHostState,
  MusicQuizTimelineHostState,
  MusicQuizTitleRevealHostState,
} from "@/composables/music-quiz/useMusicQuiz";
import api from "@/plugins/api";
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { player } from "../../fixtures/player";

vi.mock("@/plugins/web_player", () => ({
  webPlayer: { player_id: "this-browser" },
}));

vi.mock("@/plugins/i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/plugins/i18n")>()),
  $t: (key: string, values?: Array<string | number>) =>
    values?.length ? `${key} ${values.join(" ")}` : key,
}));

const hostState = {
  quiz_type: "guess_the_song",
  answer_type: "multiple_choice",
  phase: "lobby",
  name: "Quiz",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 5,
  suggestion_count: 4,
  answer_duration: 30,
  mode: "venue",
  players: [],
  created_at: 1,
  sources: [],
  join_url: "http://join",
  rounds: [],
  current_round: null,
  playback: { mode: "venue", venue_player_id: null, venue_player_name: null },
} satisfies MusicQuizGuessTheSongHostState;

const passThrough = { template: "<div><slot /></div>" };

function mountSheet(state: MusicQuizSupportedHostState) {
  return mount(MusicQuizGameSettingsSheet, {
    props: {
      open: true,
      state,
      game: getMusicQuizGameType(state.quiz_type)!,
      showPluginSettings: false,
    },
    global: {
      stubs: {
        Sheet: passThrough,
        SheetContent: passThrough,
        SheetHeader: passThrough,
        SheetTitle: passThrough,
        SheetDescription: passThrough,
      },
    },
  });
}

function settingRows(wrapper: ReturnType<typeof mountSheet>) {
  return Object.fromEntries(
    wrapper
      .findAll("dl > div")
      .map((row) => [row.get("dt").text(), row.get("dd").text()]),
  );
}

describe("MusicQuizGameSettingsSheet", () => {
  beforeEach(() => {
    api.players["this-browser"] = player({
      player_id: "this-browser",
      name: "Chrome",
    });
    api.players.kitchen = player({ player_id: "kitchen", name: "Kitchen" });
  });

  afterEach(() => {
    delete api.players["this-browser"];
    delete api.players.kitchen;
  });

  it.each([
    ["this-browser", "Chrome", "this_device"],
    ["kitchen", "Kitchen", "Kitchen"],
  ])(
    "names the %s speaker the way the rest of the app does",
    (playerId, serverName, shownName) => {
      const wrapper = mount(MusicQuizGameSettingsSheet, {
        props: {
          open: true,
          state: {
            ...hostState,
            playback: {
              mode: "venue",
              venue_player_id: playerId,
              venue_player_name: serverName,
            },
          },
          game: getMusicQuizGameType("guess_the_song")!,
          showPluginSettings: false,
        },
        global: {
          stubs: {
            Sheet: passThrough,
            SheetContent: passThrough,
            SheetHeader: passThrough,
            SheetTitle: passThrough,
            SheetDescription: passThrough,
          },
        },
      });

      expect(wrapper.text()).toContain(
        `providers.music_quiz.playback_summary_venue ${shownName}`,
      );
    },
  );

  it("shows the Music Timeline bonus settings", () => {
    const { suggestion_count: _suggestionCount, ...baseState } = hostState;
    const state = {
      ...baseState,
      quiz_type: "music_timeline",
      answer_type: "timeline",
      artist_bonus_mode: "free_text",
      title_bonus_mode: "off",
      include_similar_music: true,
      players: [],
      rounds: [],
    } satisfies MusicQuizTimelineHostState;

    const rows = settingRows(mountSheet(state));

    expect(rows).toMatchObject({
      "providers.music_quiz.timeline_artist_bonus":
        "providers.music_quiz.timeline_bonus_free_text",
      "providers.music_quiz.timeline_title_bonus":
        "providers.music_quiz.timeline_bonus_off",
      "providers.music_quiz.include_similar_music": "yes",
    });
    expect(Object.keys(rows)).not.toContain(
      "providers.music_quiz.answer_choices",
    );
  });

  it("shows the Title Reveal hint settings", () => {
    const { suggestion_count: _suggestionCount, ...baseState } = hostState;
    const state = {
      ...baseState,
      quiz_type: "title_reveal",
      answer_type: "hint_text",
      hint_speed: "fast",
      typo_tolerance: "strict",
      artist_bonus_mode: "free_text",
      players: [],
      rounds: [],
    } satisfies MusicQuizTitleRevealHostState;

    const rows = settingRows(mountSheet(state));

    expect(rows).toMatchObject({
      "providers.music_quiz.title_reveal_hint_speed":
        "providers.music_quiz.title_reveal_hint_speed_fast",
      "providers.music_quiz.title_reveal_typo_tolerance":
        "providers.music_quiz.title_reveal_typo_tolerance_strict",
      "providers.music_quiz.title_reveal_artist_bonus_setting": "yes",
      "providers.music_quiz.include_similar_music": "no",
    });
    expect(Object.keys(rows)).not.toContain(
      "providers.music_quiz.answer_choices",
    );
  });
});
