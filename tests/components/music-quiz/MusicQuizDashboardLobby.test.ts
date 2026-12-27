import MusicQuizDashboardLobby from "@/components/music-quiz/dashboard/MusicQuizDashboardLobby.vue";
import type { MusicQuizGameDefinition } from "@/components/music-quiz/game_types";
import type { MusicQuizGuessTheSongPublicState } from "@/composables/music-quiz/useMusicQuiz";
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

const { renderQrCode } = vi.hoisted(() => ({
  renderQrCode: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/helpers/qr", () => ({ renderQrCode }));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown = []) =>
    typeof values === "number" ? `${key}:${values}` : key,
}));

const game = {
  labelKey: "providers.music_quiz.game_type_guess_the_song",
  howToPlayDescriptionKey:
    "providers.music_quiz.how_to_play_guess_the_song_description",
} as MusicQuizGameDefinition;

function lobbyState(names: string[]): MusicQuizGuessTheSongPublicState {
  return {
    quiz_type: "guess_the_song",
    answer_type: "multiple_choice",
    phase: "lobby",
    name: "Quiz",
    include_similar_music: false,
    auto_start_at: null,
    round_count: 10,
    suggestion_count: 4,
    answer_duration: 20,
    mode: "venue",
    players: names.map((name) => ({
      name,
      score: 0,
      ready: false,
      answered: false,
      active_from_round: 0,
    })),
    current_round: null,
  };
}

function mountLobby(names: string[], joinLink?: string) {
  return mount(MusicQuizDashboardLobby, {
    props: { state: lobbyState(names), game, joinLink },
    global: { stubs: { MusicQuizAutoStartStatus: true } },
  });
}

describe("MusicQuizDashboardLobby", () => {
  it("invites players with the join QR and explains the game", async () => {
    const wrapper = mountLobby([], "http://ma/join");
    await flushPromises();

    expect(renderQrCode).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      "http://ma/join",
      expect.any(Number),
    );
    expect(wrapper.text()).toContain(
      "providers.music_quiz.dashboard_scan_to_join",
    );
    expect(wrapper.text()).toContain(
      "providers.music_quiz.how_to_play_guess_the_song_description",
    );
    expect(wrapper.text()).toContain(
      "providers.music_quiz.setup_rules_rounds:10",
    );
    expect(wrapper.text()).toContain(
      "providers.music_quiz.setup_rules_seconds:20",
    );
    expect(wrapper.text()).toContain("providers.music_quiz.waiting_for_start");
  });

  it("leaves the QR column out when the server reports no join url", () => {
    const wrapper = mountLobby(["Ana"]);

    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-join"]').exists(),
    ).toBe(false);
  });

  it("lists the joined players by name in a grid that scrolls instead of clipping", () => {
    const wrapper = mountLobby(["Bob", "Alice"], "http://ma/join");

    const grid = wrapper.get(
      '[data-testid="music-quiz-dashboard-player-grid"]',
    );
    expect(grid.classes()).toContain("overflow-y-auto");
    expect(
      grid
        .findAll('[data-testid="dashboard-player-bubble"]')
        .map((bubble) => bubble.text()),
    ).toEqual(["ALAlice", "BOBob"]);
  });
});
