import MusicQuizDashboardView from "@/views/MusicQuizDashboardView.vue";
import {
  ProviderType,
  type ProviderConfig,
  type Scope,
} from "@/plugins/api/interfaces";
import type { MusicAssistantApi } from "@/plugins/api";
import { webPlayer } from "@/plugins/web_player";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { providerConfig } from "../fixtures/providerConfig";

const {
  apiMock,
  mockAdminState,
  mockGetProviderConfigs,
  mockResolveMusicQuizDefinition,
  mockRouterPush,
  mockSendCommand,
  mockSubscribe,
  mockToastError,
} = vi.hoisted(() => ({
  apiMock: { state: { value: "connected" as string } },
  mockAdminState: {
    current: undefined as { value: boolean } | undefined,
  },
  mockGetProviderConfigs: vi.fn<MusicAssistantApi["getProviderConfigs"]>(),
  mockResolveMusicQuizDefinition: vi.fn(),
  mockRouterPush: vi.fn(),
  mockSendCommand: vi.fn(),
  mockSubscribe: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock("@/components/music-quiz/game_types", () => ({
  getMusicQuizPhaseLabelKey: () =>
    "providers.music_quiz.phase_waiting_for_players",
  MUSIC_QUIZ_GAME_TYPES: [],
  resolveMusicQuizDefinition: mockResolveMusicQuizDefinition,
  supportsMusicQuizListenIn: vi.fn(() => false),
}));

vi.mock("@/plugins/api", async () => {
  // The connection banner re-renders on api.state, so the mock has to carry a
  // real ref: assignments to a plain { value } would never reach the computed.
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  apiMock.state = ref(apiMock.state.value);
  const api = {
    sendCommand: mockSendCommand,
    subscribe: mockSubscribe,
    getProviderConfigs: mockGetProviderConfigs,
    state: apiMock.state,
  };
  return {
    api,
    default: api,
    ConnectionState: {
      RECONNECTING: "reconnecting",
      DISCONNECTED: "disconnected",
    },
  };
});

vi.mock("@/plugins/auth", async () => {
  const { ref } = await import("vue");
  const { BUILTIN_ROLE_SCOPES, scopeChecker } =
    await import("../fixtures/scopes");
  const isAdmin = ref(false);
  mockAdminState.current = isAdmin;
  return {
    authManager: {
      // a member until a test hands out the admin role
      hasScope: (scope: Scope) =>
        scopeChecker(
          isAdmin.value ? BUILTIN_ROLE_SCOPES.admin : BUILTIN_ROLE_SCOPES.user,
        )(scope),
    },
  };
});

vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({
    push: mockRouterPush,
  }),
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("vue-sonner", () => ({
  toast: {
    error: mockToastError,
  },
}));

describe("MusicQuizDashboardView", () => {
  beforeEach(() => {
    apiMock.state.value = "connected";
    mockSendCommand.mockReset();
    mockSubscribe.mockReset();
    mockToastError.mockReset();
    mockGetProviderConfigs.mockReset();
    mockResolveMusicQuizDefinition.mockReset();
    mockRouterPush.mockReset();
    if (mockAdminState.current) mockAdminState.current.value = false;
    mockGetProviderConfigs.mockResolvedValue([]);
    mockSendCommand.mockImplementation((command: string) => {
      if (command === "music_quiz/available_quiz_types") {
        return Promise.resolve(["guess_the_song", "music_timeline"]);
      }
      if (command === "music_quiz/playback_options") {
        return Promise.resolve({
          default_playback_mode: "venue",
          default_venue_player_id: "living-room",
          venue_available: true,
          remote_available: true,
          venue_players: [{ player_id: "living-room", name: "Living Room" }],
        });
      }
      return Promise.resolve(null);
    });
    mockSubscribe.mockReturnValue(() => {});
  });

  it("warns the host when the connection degrades", async () => {
    const wrapper = mountDashboard();
    await flushPromises();
    const banner = wrapper.findComponent({
      name: "MusicQuizConnectionBanners",
    });
    expect(banner.props("degraded")).toBe(false);

    apiMock.state.value = "reconnecting";
    await nextTick();

    expect(banner.props("degraded")).toBe(true);
    wrapper.unmount();
  });

  it("renders a compact empty state and opens setup on demand", async () => {
    const wrapper = mountDashboard();
    await flushPromises();

    expect(mockSendCommand).toHaveBeenCalledWith("music_quiz/get");
    expect(mockSendCommand).toHaveBeenCalledWith(
      "music_quiz/available_quiz_types",
    );
    expect(mockToastError).not.toHaveBeenCalled();
    expect(mockGetProviderConfigs).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="music-quiz-settings"]').exists()).toBe(
      false,
    );
    expect(wrapper.text()).toContain("providers.music_quiz.no_active_game");
    expect(wrapper.find('[data-testid="new-game"]').exists()).toBe(false);
    expect(wrapper.findAll('[data-testid="new-game-empty"]')).toHaveLength(1);
    expect(
      wrapper.find('[data-testid="music-quiz-stepped-setup"]').exists(),
    ).toBe(false);

    await wrapper.get('[data-testid="new-game-empty"]').trigger("click");

    const setupDialog = wrapper.get('[data-testid="setup-dialog"]');
    expect(setupDialog.classes()).toEqual(
      expect.arrayContaining(["sm:max-w-[calc(100%-2rem)]", "lg:max-w-3xl"]),
    );
    expect(setupDialog.classes()).not.toContain("sm:max-w-3xl");
    expect(
      wrapper.find('[data-testid="music-quiz-stepped-setup"]').exists(),
    ).toBe(true);

    wrapper.unmount();
  });

  it("offers casting the quiz dashboard, also to non-admins", async () => {
    const wrapper = mountDashboard();
    await flushPromises();

    const cast = wrapper.get('[data-testid="music-quiz-cast"]');
    expect(cast.attributes("data-dashboard")).toBe("music_quiz");
    // casting is a host action, unlike the admin-only provider settings shortcut
    expect(wrapper.find('[data-testid="music-quiz-settings"]').exists()).toBe(
      false,
    );
  });

  it("retains playback changes when setup is cancelled and reopened", async () => {
    const wrapper = mountDashboard();
    await flushPromises();

    await wrapper.get('[data-testid="new-game-empty"]').trigger("click");
    await flushPromises();
    await wrapper
      .get('[data-testid="select-remote-playback"]')
      .trigger("click");
    await wrapper.get('[data-testid="cancel-setup"]').trigger("click");

    expect(
      wrapper.find('[data-testid="music-quiz-stepped-setup"]').exists(),
    ).toBe(false);

    await wrapper.get('[data-testid="new-game-empty"]').trigger("click");
    await flushPromises();

    expect(wrapper.get('[data-testid="playback-mode"]').text()).toBe("remote");
  });

  it.each([
    { webPlayerId: "laptop", primed: true },
    { webPlayerId: "other-browser", primed: false },
  ])(
    "unlocks the audio of this browser only when it creates a game played here ($webPlayerId)",
    async ({ webPlayerId, primed }) => {
      const primeAudio = vi
        .spyOn(webPlayer, "primeAudio")
        .mockReturnValue(true);
      webPlayer.player_id = webPlayerId;
      try {
        const wrapper = mountDashboard();
        await flushPromises();

        await wrapper.get('[data-testid="new-game-empty"]').trigger("click");
        await flushPromises();
        await wrapper.get('[data-testid="create-on-laptop"]').trigger("click");

        const createCall = mockSendCommand.mock.calls.findIndex(
          ([command]) => command === "music_quiz/create",
        );
        expect(createCall).toBeGreaterThanOrEqual(0);
        expect(primeAudio).toHaveBeenCalledTimes(primed ? 1 : 0);
        if (primed) {
          // within the click, before the create request goes out
          expect(primeAudio.mock.invocationCallOrder[0]).toBeLessThan(
            mockSendCommand.mock.invocationCallOrder[createCall],
          );
        }
      } finally {
        primeAudio.mockRestore();
        webPlayer.player_id = null;
      }
    },
  );

  it("resolves the admin settings shortcut and routes to its provider config", async () => {
    if (mockAdminState.current) mockAdminState.current.value = true;
    mockGetProviderConfigs.mockResolvedValue([
      musicQuizProviderConfig("music_quiz--instance"),
    ]);
    const wrapper = mountDashboard();
    await flushPromises();

    expect(mockGetProviderConfigs).toHaveBeenCalledWith(
      ProviderType.PLUGIN,
      "music_quiz",
    );
    const settings = wrapper.get('[data-testid="music-quiz-settings"]');
    expect(settings.attributes("aria-label")).toBe(
      "providers.music_quiz.settings",
    );
    expect(settings.attributes("title")).toBe("providers.music_quiz.settings");

    await settings.trigger("click");
    expect(mockRouterPush).toHaveBeenCalledWith({
      name: "editprovider",
      params: { instanceId: "music_quiz--instance" },
    });
  });

  it("keeps Quiz available when provider settings resolution fails", async () => {
    if (mockAdminState.current) mockAdminState.current.value = true;
    mockGetProviderConfigs.mockRejectedValue(new Error("Unavailable"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const wrapper = mountDashboard();
    await flushPromises();

    expect(wrapper.find('[data-testid="music-quiz-settings"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-testid="new-game-empty"]').exists()).toBe(true);
    expect(mockToastError).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledOnce();
    consoleError.mockRestore();
  });

  it("resolves the settings shortcut when admin access arrives after mount", async () => {
    mockGetProviderConfigs.mockResolvedValue([
      musicQuizProviderConfig("music_quiz--instance"),
    ]);
    const wrapper = mountDashboard();
    await flushPromises();

    expect(mockGetProviderConfigs).not.toHaveBeenCalled();

    if (mockAdminState.current) mockAdminState.current.value = true;
    await flushPromises();

    expect(mockGetProviderConfigs).toHaveBeenCalledWith(
      ProviderType.PLUGIN,
      "music_quiz",
    );
    expect(wrapper.find('[data-testid="music-quiz-settings"]').exists()).toBe(
      true,
    );
  });

  it("opens the participant view in the current tab", async () => {
    mockActiveLobbyGame();
    const wrapper = mountDashboard();
    await flushPromises();

    await wrapper.get('[data-testid="music-quiz-play-along"]').trigger("click");

    expect(mockRouterPush).toHaveBeenCalledWith({ name: "guest-quiz" });
  });

  it("opens this game's settings during a game, with the plugin settings one tap further", async () => {
    if (mockAdminState.current) mockAdminState.current.value = true;
    mockGetProviderConfigs.mockResolvedValue([
      musicQuizProviderConfig("music_quiz--instance"),
    ]);
    mockActiveLobbyGame();
    const wrapper = mountDashboard();
    await flushPromises();

    const settings = wrapper.get('[data-testid="music-quiz-settings"]');
    expect(settings.attributes("aria-label")).toBe(
      "providers.music_quiz.game_settings_title",
    );
    expect(settings.attributes("title")).toBe(
      "providers.music_quiz.game_settings_title",
    );

    await settings.trigger("click");

    // during a game, Settings stays on the quiz page
    expect(mockRouterPush).not.toHaveBeenCalled();
    const sheet = wrapper.get('[data-testid="game-settings-sheet"]');
    expect(sheet.attributes("data-show-plugin-settings")).toBe("true");

    await sheet.get('[data-testid="sheet-plugin-settings"]').trigger("click");
    expect(mockRouterPush).toHaveBeenCalledWith({
      name: "editprovider",
      params: { instanceId: "music_quiz--instance" },
    });
  });
});

function mockActiveLobbyGame() {
  mockResolveMusicQuizDefinition.mockReturnValue(createDefinition());
  mockSendCommand.mockImplementation((command: string) => {
    if (command === "music_quiz/get") {
      return Promise.resolve({
        quiz_type: "guess_the_song",
        answer_type: "multiple_choice",
        phase: "lobby",
        name: "Quiz",
        round_count: 3,
        players: [],
        current_round: null,
        mode: "venue",
      });
    }
    if (command === "music_quiz/available_quiz_types") {
      return Promise.resolve(["guess_the_song"]);
    }
    if (command === "music_quiz/playback_options") {
      return Promise.resolve({
        default_playback_mode: "venue",
        default_venue_player_id: "living-room",
        venue_available: true,
        remote_available: true,
        venue_players: [],
      });
    }
    return Promise.resolve(null);
  });
}

function musicQuizProviderConfig(instanceId: string): ProviderConfig {
  return providerConfig({
    type: ProviderType.PLUGIN,
    domain: "music_quiz",
    instance_id: instanceId,
  });
}

function mountDashboard() {
  return mount(MusicQuizDashboardView, {
    global: {
      stubs: {
        AlertDialog: true,
        Dialog: {
          props: ["open"],
          emits: ["update:open"],
          template:
            '<div v-if="open"><slot /><button data-testid="cancel-setup" @click="$emit(\'update:open\', false)">Cancel</button></div>',
        },
        DialogContent: {
          template: '<div data-testid="setup-dialog"><slot /></div>',
        },
        DialogDescription: true,
        DialogHeader: {
          template: "<header><slot /></header>",
        },
        DialogTitle: {
          template: "<h2><slot /></h2>",
        },
        Card: {
          template: "<div><slot /></div>",
        },
        CardContent: {
          template: "<div><slot /></div>",
        },
        MusicQuizConnectionBanners: true,
        MusicQuizQrCard: true,
        MusicQuizGameSettingsSheet: {
          props: ["open", "showPluginSettings"],
          emits: ["update:open", "plugin-settings"],
          template:
            '<div v-if="open" data-testid="game-settings-sheet" :data-show-plugin-settings="String(showPluginSettings)"><button data-testid="sheet-plugin-settings" @click="$emit(\'plugin-settings\')" /></div>',
        },
        MusicQuizHostPanel: {
          template: '<div><slot name="game" /></div>',
        },
        ShowDashboardButton: {
          props: ["dashboard"],
          template:
            '<button data-testid="music-quiz-cast" :data-dashboard="dashboard" />',
        },
        MusicQuizSessionHeader: {
          template: '<header><slot name="actions" /></header>',
        },
        MusicQuizSessionPanels: true,
        MusicQuizSteppedSetup: {
          props: ["playbackSelection"],
          emits: ["update:playbackSelection", "create"],
          setup: () => ({
            laptopRequest: {
              quiz_type: "guess_the_song",
              playback_mode: "venue",
              venue_player_id: "laptop",
            },
          }),
          template:
            '<div data-testid="music-quiz-stepped-setup"><span data-testid="playback-mode">{{ playbackSelection.mode }}</span><button data-testid="select-remote-playback" @click="$emit(\'update:playbackSelection\', { mode: \'remote\', venuePlayerId: \'living-room\' })">Remote</button><button data-testid="create-on-laptop" @click="$emit(\'create\', laptopRequest)">Create</button></div>',
        },
      },
    },
  });
}

function createDefinition() {
  return {
    game: {
      adapters: {
        host: { template: "<div />" },
        hostPanel: { template: "<div />" },
        present: { template: "<div />" },
      },
      icon: { template: "<span />" },
      labelKey: "providers.music_quiz.title",
      supportsListenIn: false,
      usesRevealCountdown: false,
    },
    answer: {
      adapters: {
        host: { template: "<div />" },
        present: { template: "<div />" },
      },
    },
  };
}
