import { getMusicQuizGameType } from "@/components/music-quiz/game_types";
import MusicQuizGameSettingsSheet from "@/components/music-quiz/MusicQuizGameSettingsSheet.vue";
import type { MusicQuizGuessTheSongHostState } from "@/composables/music-quiz/useMusicQuiz";
import api from "@/plugins/api";
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { player } from "../../fixtures/player";

vi.mock("@/helpers/players", () => ({
  isBuiltinPlayer: (candidate: { player_id: string }) =>
    candidate.player_id === "this-browser",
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
});
