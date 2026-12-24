import MusicQuizDashboardStageView from "@/views/MusicQuizDashboardStageView.vue";
import type { MusicQuizPublicState } from "@/composables/music-quiz/useMusicQuiz";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock, dashboardMock, mockResolveMusicQuizDefinition } = vi.hoisted(
  () => ({
    apiMock: { state: { value: "connected" as string } },
    dashboardMock: {
      state: { value: null } as { value: MusicQuizPublicState | null },
      loading: { value: false },
    },
    mockResolveMusicQuizDefinition: vi.fn(),
  }),
);

vi.mock("@/plugins/api", async () => {
  // The connection banner re-renders on api.state, so the mock has to carry a
  // real ref: assignments to a plain { value } would never reach the computed.
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  apiMock.state = ref(apiMock.state.value);
  const api = { state: apiMock.state };
  return {
    api,
    default: api,
    ConnectionState: {
      RECONNECTING: "reconnecting",
      DISCONNECTED: "disconnected",
    },
  };
});

vi.mock("@/composables/music-quiz/useMusicQuizDashboard", async () => {
  const { computed, ref } = await vi.importActual<typeof import("vue")>("vue");
  const state = ref<MusicQuizPublicState | null>(null);
  const loading = ref(dashboardMock.loading.value);
  dashboardMock.state = state;
  dashboardMock.loading = loading;
  const currentRound = computed(() =>
    state.value && "current_round" in state.value
      ? (state.value.current_round ?? null)
      : null,
  );
  const joinLink = computed(() => state.value?.join_url ?? "");
  return {
    useMusicQuizDashboard: () => ({
      state,
      loading,
      currentRound,
      joinLink,
      fetchState: vi.fn(),
    }),
  };
});

vi.mock("@/components/music-quiz/game_types", () => ({
  getMusicQuizPhaseLabelKey: (_game: unknown, phase: string) =>
    `providers.music_quiz.phase_${phase}`,
  resolveMusicQuizDefinition: mockResolveMusicQuizDefinition,
}));

vi.mock("@/helpers/utils", () => ({
  getMediaImageUrl: (url: string) => url,
}));

vi.mock("@/helpers/qr", () => ({
  renderQrCode: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown = []) =>
    Array.isArray(values) && values.length
      ? `${key}:${String(values[0])}`
      : key,
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
}));

const guessTheSongRound = {
  round_index: 2,
  started_at: 10,
  deadline: Date.now() / 1000 + 20,
  auto_advance_at: null,
  question: null,
  suggestions: [{ suggestion_id: "one", label: "One" }],
};

const roundAdapterProps = {
  state: Object,
  currentRound: Object,
  answeringPromptKey: String,
};

function lobbyState(
  overrides: Record<string, unknown> = {},
): MusicQuizPublicState {
  return {
    quiz_type: "guess_the_song",
    answer_type: "multiple_choice",
    phase: "lobby",
    name: "Friday Quiz",
    include_similar_music: false,
    auto_start_at: null,
    round_count: 10,
    suggestion_count: 4,
    answer_duration: 30,
    mode: "venue",
    players: [],
    current_round: null,
    join_url: "http://ma/join",
    ...overrides,
  } as MusicQuizPublicState;
}

function player(name: string, score: number, points?: number) {
  return {
    name,
    score,
    ready: false,
    answered: points !== undefined,
    active_from_round: 0,
    ...(points !== undefined
      ? { last_answer: { suggestion_id: "one", points } }
      : {}),
  };
}

function createDefinition(presentBody = false) {
  return {
    game: {
      id: "guess_the_song",
      icon: { template: "<svg />" },
      answeringPromptKey: "providers.music_quiz.name_that_track",
      adapters: {
        dashboard: {
          props: roundAdapterProps,
          template:
            '<div data-testid="game-dashboard" :data-prompt="answeringPromptKey" />',
        },
        ...(presentBody
          ? { presentBody: { template: '<div data-testid="present-body" />' } }
          : {}),
      },
    },
    answer: {
      adapters: {
        dashboard: {
          props: roundAdapterProps,
          template: '<div data-testid="answer-dashboard" />',
        },
        dashboardReveal: {
          props: roundAdapterProps,
          template: '<div data-testid="answer-dashboard-reveal" />',
        },
      },
    },
  };
}

function mountView() {
  return mount(MusicQuizDashboardStageView, {
    global: {
      stubs: {
        MusicQuizConnectionBanners: true,
        MusicQuizPreparingState: true,
        MusicQuizDashboardLobby: {
          props: { joinLink: String },
          template:
            '<div data-testid="music-quiz-dashboard-lobby" :data-join-link="joinLink" />',
        },
        MusicQuizDashboardFinale: {
          props: { rows: Array, winnerText: String, awards: Array },
          template:
            '<div data-testid="music-quiz-dashboard-finished" :data-rows="rows.length" :data-awards="awards?.length ?? 0">{{ winnerText }}</div>',
        },
      },
    },
  });
}

describe("MusicQuizDashboardStageView", () => {
  beforeEach(() => {
    apiMock.state.value = "connected";
    dashboardMock.state.value = null;
    dashboardMock.loading.value = false;
    mockResolveMusicQuizDefinition.mockReset();
    mockResolveMusicQuizDefinition.mockReturnValue(createDefinition());
  });

  it("shows the waiting screen without an active game", () => {
    const wrapper = mountView();

    expect(
      wrapper.get('[data-testid="music-quiz-dashboard-waiting"]').text(),
    ).toContain("providers.music_quiz.dashboard_waiting");
    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-lobby"]').exists(),
    ).toBe(false);
    wrapper.unmount();
  });

  it("hides the waiting screen while the cold fetch is still in flight", () => {
    dashboardMock.loading.value = true;
    const wrapper = mountView();

    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-waiting"]').exists(),
    ).toBe(false);
    wrapper.unmount();
  });

  it("falls back to the waiting screen for an unsupported game type", () => {
    mockResolveMusicQuizDefinition.mockReturnValue(undefined);
    dashboardMock.state.value = lobbyState({ quiz_type: "future_game" });
    const wrapper = mountView();

    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-waiting"]').exists(),
    ).toBe(true);
    wrapper.unmount();
  });

  it("opens the lobby with the quiz name and the join link, without round progress", () => {
    dashboardMock.state.value = lobbyState();
    const wrapper = mountView();

    expect(
      wrapper
        .get('[data-testid="music-quiz-dashboard-lobby"]')
        .attributes("data-join-link"),
    ).toBe("http://ma/join");
    expect(wrapper.text()).toContain("Friday Quiz");
    expect(wrapper.text()).toContain("providers.music_quiz.phase_lobby");
    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-round"]').exists(),
    ).toBe(false);
    // the lobby has its own big QR, so the header leaves its late-join one out
    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-late-join"]').exists(),
    ).toBe(false);
    wrapper.unmount();
  });

  it("marks the phase label as a live region for screen readers", () => {
    dashboardMock.state.value = lobbyState();
    const wrapper = mountView();

    const phaseLabel = wrapper.get('[role="status"]');
    expect(phaseLabel.attributes("aria-live")).toBe("polite");
    expect(phaseLabel.attributes("aria-atomic")).toBe("true");
    wrapper.unmount();
  });

  it("shows the game's hero, the answer area, the timer and the late-join QR while answering", () => {
    dashboardMock.state.value = lobbyState({
      phase: "answering",
      current_round: guessTheSongRound,
      players: [player("Alice", 100)],
    });
    const wrapper = mountView();

    expect(
      wrapper.get('[data-testid="game-dashboard"]').attributes("data-prompt"),
    ).toBe("providers.music_quiz.name_that_track");
    expect(wrapper.find('[data-testid="answer-dashboard"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.find('[data-testid="answer-dashboard-reveal"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-timer-bar"]').exists(),
    ).toBe(true);
    expect(
      wrapper.get('[data-testid="music-quiz-dashboard-clock"]').text(),
    ).toContain("providers.music_quiz.dashboard_time_left");
    expect(
      wrapper.get('[data-testid="music-quiz-dashboard-round"]').text(),
    ).toBe("providers.music_quiz.round_label 3 / 10");
    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-late-join"]').exists(),
    ).toBe(true);
    wrapper.unmount();
  });

  it("leaves the late-join QR out on the last round, which nobody can join anymore", () => {
    dashboardMock.state.value = lobbyState({
      phase: "answering",
      current_round: { ...guessTheSongRound, round_index: 9 },
    });
    const wrapper = mountView();

    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-late-join"]').exists(),
    ).toBe(false);
    wrapper.unmount();
  });

  it("renders the answer type's dashboard adapter while answering", () => {
    const definition = createDefinition();
    mockResolveMusicQuizDefinition.mockReturnValue({
      ...definition,
      answer: {
        adapters: {
          ...definition.answer.adapters,
          dashboard: {
            props: { state: Object, currentRound: Object },
            template:
              '<div data-testid="answer-dashboard">{{ currentRound.round_index }}</div>',
          },
        },
      },
    });
    dashboardMock.state.value = lobbyState({
      phase: "answering",
      current_round: guessTheSongRound,
    });
    const wrapper = mountView();

    expect(wrapper.get('[data-testid="answer-dashboard"]').text()).toBe("2");
    wrapper.unmount();
  });

  it("washes the reveal artwork behind the stage and ranks the round beside the game", () => {
    dashboardMock.state.value = lobbyState({
      phase: "reveal",
      current_round: {
        ...guessTheSongRound,
        auto_advance_at: Date.now() / 1000 + 8,
        answer_label: "Song - Artist",
        image_url: "http://example.com/art.jpg",
      },
      players: [player("Alice", 300, 200), player("Bob", 200, 0)],
    });
    const wrapper = mountView();

    expect(
      wrapper
        .get('[data-testid="music-quiz-dashboard-backdrop"]')
        .attributes("style"),
    ).toContain("http://example.com/art.jpg");
    const layout = wrapper.get(
      '[data-testid="music-quiz-dashboard-reveal-layout"]',
    );
    expect(layout.find('[data-testid="game-dashboard"]').exists()).toBe(true);
    expect(
      layout.find('[data-testid="answer-dashboard-reveal"]').exists(),
    ).toBe(true);
    // Bob led before this round: Alice moved up past him
    const rows = layout.findAll('[data-testid="dashboard-leaderboard-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0].text()).toContain("Alice");
    expect(rows[0].text()).toContain("+200");
    expect(rows[0].text()).toContain(
      "providers.music_quiz.dashboard_rank_up:1",
    );
    expect(rows[1].text()).toContain("Bob");
    expect(rows[1].text()).toContain("+0");
    expect(rows[1].text()).toContain(
      "providers.music_quiz.dashboard_rank_down:1",
    );
    expect(
      wrapper.get('[data-testid="music-quiz-dashboard-clock"]').text(),
    ).toContain("providers.music_quiz.dashboard_next_round");
    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-timer-bar"]').exists(),
    ).toBe(false);
    wrapper.unmount();
  });

  it("names the fastest player above a game's own layout and keeps its countdown out of the header", () => {
    mockResolveMusicQuizDefinition.mockReturnValue(createDefinition(true));
    dashboardMock.state.value = lobbyState({
      phase: "reveal",
      current_round: {
        ...guessTheSongRound,
        auto_advance_at: Date.now() / 1000 + 8,
        fastest: { name: "Alice", seconds: 2.5 },
      },
      players: [player("Alice", 100, 100)],
    });
    const wrapper = mountView();

    expect(wrapper.find('[data-testid="present-body"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="round-fastest"]').text()).toContain(
      "providers.music_quiz.stats_round_fastest:Alice",
    );
    expect(
      wrapper.get('[data-testid="music-quiz-dashboard-next-round"]').text(),
    ).toContain("providers.music_quiz.next_round_in");
    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-clock"]').exists(),
    ).toBe(false);
    expect(wrapper.find('[data-testid="game-dashboard"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("hands the finale the top of the board, the winner and the awards", () => {
    dashboardMock.state.value = lobbyState({
      phase: "finished",
      current_round: { ...guessTheSongRound, image_url: null },
      players: Array.from({ length: 10 }, (_, index) =>
        player(`P${index}`, 1000 - index * 100),
      ),
      awards: [{ kind: "most_correct", names: ["P0"], value: 3 }],
    });
    const wrapper = mountView();

    const finale = wrapper.get('[data-testid="music-quiz-dashboard-finished"]');
    expect(finale.attributes("data-rows")).toBe("8");
    expect(finale.attributes("data-awards")).toBe("1");
    expect(finale.text()).toContain("providers.music_quiz.winner_single");
    wrapper.unmount();
  });

  it("returns to the waiting screen when the game is removed mid-cast", async () => {
    dashboardMock.state.value = lobbyState();
    const wrapper = mountView();
    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-lobby"]').exists(),
    ).toBe(true);

    dashboardMock.state.value = null;
    await nextTick();

    expect(
      wrapper.find('[data-testid="music-quiz-dashboard-waiting"]').exists(),
    ).toBe(true);
    wrapper.unmount();
  });

  it("warns the room when the connection degrades", async () => {
    dashboardMock.state.value = lobbyState();
    const wrapper = mountView();
    const banner = wrapper.findComponent({
      name: "MusicQuizConnectionBanners",
    });
    expect(banner.props("degraded")).toBe(false);

    apiMock.state.value = "reconnecting";
    await nextTick();

    expect(banner.props("degraded")).toBe(true);
    wrapper.unmount();
  });
});
