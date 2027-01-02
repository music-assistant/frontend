import SendspinPlayer from "@/components/SendspinPlayer.vue";
import { BrowserMediaControlsMode } from "@/helpers/device_settings";
import { hasPlayerClock, resolvePlayerClock } from "@/helpers/playerClock";
import type { MusicAssistantApi } from "@/plugins/api";
import { PlaybackState, type User } from "@/plugins/api/interfaces";
import {
  webPlayer,
  webPlayerOutput,
  WebPlayerMode,
  type WebPlayerAudioUnlock,
} from "@/plugins/web_player";
import { flushPromises, mount } from "@vue/test-utils";
import { user } from "../fixtures/user";
import { nextTick } from "vue";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

interface SendspinState {
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  playerState: "synchronized" | "error";
}

const { originalUserAgentDescriptor } = vi.hoisted(() => {
  const originalUserAgentDescriptor = Object.getOwnPropertyDescriptor(
    navigator,
    "userAgent",
  );
  Object.defineProperty(navigator, "userAgent", {
    configurable: true,
    value: "iPhone",
  });
  return { originalUserAgentDescriptor };
});

afterAll(() => {
  if (originalUserAgentDescriptor) {
    Object.defineProperty(navigator, "userAgent", originalUserAgentDescriptor);
  } else {
    Reflect.deleteProperty(navigator, "userAgent");
  }
});

// Only the fields the component and the timing helper read are mocked.
interface MockPlayer {
  player_id?: string;
  active_source?: string;
  playback_state?: PlaybackState;
  synced_to?: string;
  group_members: string[];
}

interface MockQueue {
  queue_id: string;
  state?: PlaybackState;
  active?: boolean;
  items?: number;
  current_item?: { extra_attributes?: { playback_speed?: number } };
}

const {
  authState,
  apiMock,
  storeMock,
  mockGetWebPlayerName,
  mockPlayerCommandNext,
  mockPlayerCommandPause,
  mockPlayerCommandPlay,
  mockPlayerCommandPrevious,
  mockPlayerCommandSeek,
  mockPrepareSendspinSession,
  mockRegisterWebPlayerAudioUnlock,
  mockSendCommand,
  mockSendspinConnect,
  mockSendspinDestroy,
  mockSendspinSetMuted,
  mockSendspinSetVolume,
  mockSendspinUnlock,
  mockUseMediaBrowserMetaData,
  routeState,
  sendspinState,
} = vi.hoisted(() => {
  const mockPlayerCommandNext = vi.fn<MusicAssistantApi["playerCommandNext"]>();
  const mockPlayerCommandPause =
    vi.fn<MusicAssistantApi["playerCommandPause"]>();
  const mockPlayerCommandPlay = vi.fn<MusicAssistantApi["playerCommandPlay"]>();
  const mockPlayerCommandPrevious =
    vi.fn<MusicAssistantApi["playerCommandPrevious"]>();
  const mockPlayerCommandSeek = vi.fn<MusicAssistantApi["playerCommandSeek"]>();
  const mockSendCommand = vi.fn<MusicAssistantApi["sendCommand"]>();
  return {
    authState: {
      guest: null as "music_quiz" | "party" | null,
      dashboardViewer: false,
    },
    // Mutable so tests can drive the players/queues the seek handlers read.
    apiMock: {
      players: {} as Record<string, MockPlayer>,
      queues: {} as Record<string, MockQueue>,
      queueElapsedTime: {} as Record<
        string,
        { elapsed_time?: number; elapsed_time_last_updated?: number }
      >,
      playerCommandNext: mockPlayerCommandNext,
      playerCommandPause: mockPlayerCommandPause,
      playerCommandPlay: mockPlayerCommandPlay,
      playerCommandPrevious: mockPlayerCommandPrevious,
      playerCommandSeek: mockPlayerCommandSeek,
      sendCommand: mockSendCommand,
    },
    storeMock: {
      activePlayerId: "active-player",
      activePlayer: undefined as MockPlayer | undefined,
      currentUser: undefined as User | undefined,
    },
    mockGetWebPlayerName: vi.fn<(owner?: User) => string>(() => "Browser"),
    mockPlayerCommandNext,
    mockPlayerCommandPause,
    mockPlayerCommandPlay,
    mockPlayerCommandPrevious,
    mockPlayerCommandSeek,
    mockPrepareSendspinSession: vi.fn(),
    mockRegisterWebPlayerAudioUnlock:
      vi.fn<(handler: WebPlayerAudioUnlock) => void>(),
    mockSendCommand,
    mockSendspinConnect: vi.fn<() => Promise<void>>(),
    mockSendspinDestroy: vi.fn<(reason?: string) => void>(),
    mockSendspinSetMuted: vi.fn<(muted: boolean) => void>(),
    mockSendspinSetVolume: vi.fn<(volume: number) => void>(),
    mockSendspinUnlock: vi.fn<() => Promise<void>>(),
    sendspinState: {
      pairingToken: null as string | null,
      trackProgress: null as { positionMs: number } | null,
      // the mute the SDK restores from its own storage when a player is created
      restoredMuted: false,
      lastOptions: null as {
        clientName?: string;
        reconnect?: { onReconnected?: () => void };
        onStateChange?: (state: SendspinState) => void;
      } | null,
    },
    mockUseMediaBrowserMetaData: vi.fn(() => vi.fn()),
    routeState: {
      current: null as { meta: Record<string, unknown> } | null,
    },
  };
});

vi.mock("@/helpers/useMediaBrowserMetaData", () => ({
  useMediaBrowserMetaData: mockUseMediaBrowserMetaData,
}));

vi.mock("@/plugins/auth", () => ({
  default: {
    isGuestAccessSession: () => authState.guest !== null,
    isMusicQuizGuest: () => authState.guest === "music_quiz",
    isPartyGuest: () => authState.guest === "party",
    isDashboardViewer: () => authState.dashboardViewer,
  },
}));

vi.mock("vue-router", async () => {
  const { shallowReactive } =
    await vi.importActual<typeof import("vue")>("vue");
  routeState.current = shallowReactive({ meta: {} });
  return {
    useRoute: () => routeState.current,
  };
});

vi.mock("@/plugins/api", () => ({
  default: apiMock,
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

vi.mock("@/plugins/web_player", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return {
    WebPlayerMode: {
      DISABLED: "disabled",
      CONTROLS_ONLY: "controls_only",
      SENDSPIN_ONLY: "sendspin_only",
      SENDSPIN_WITH_CONTROLS: "sendspin_with_controls",
    },
    clearWebPlayerAudioUnlock: vi.fn(),
    isPlaybackMode: (mode: string) =>
      mode === "sendspin_only" || mode === "sendspin_with_controls",
    registerWebPlayerAudioUnlock: mockRegisterWebPlayerAudioUnlock,
    webPlayer: reactive({
      browserControlsMode: "web_player",
      interacted: false,
      mode: "sendspin_only",
      tabMode: "sendspin_only",
    }),
    webPlayerOutput: reactive({ volume: 100, muted: false }),
  };
});

vi.mock("@/plugins/sendspin-connection", () => ({
  isDirectConnection: () => true,
  prepareSendspinSession: mockPrepareSendspinSession,
}));

vi.mock("@/helpers/players", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/helpers/players")>()),
  getWebPlayerName: mockGetWebPlayerName,
}));

vi.mock("@sendspin/sendspin-js", () => ({
  SendspinPlayer: class {
    private state: SendspinState = {
      isPlaying: false,
      volume: 100,
      muted: sendspinState.restoredMuted,
      playerState: "synchronized",
    };
    constructor(options: (typeof sendspinState)["lastOptions"]) {
      // State a test emits becomes this player's state, as in the SDK.
      sendspinState.lastOptions = options && {
        ...options,
        onStateChange: (state) => {
          this.state = state;
          options.onStateChange?.(state);
        },
      };
    }
    connect = mockSendspinConnect;
    get pairingToken() {
      return sendspinState.pairingToken;
    }
    destroy = mockSendspinDestroy;
    get trackProgress() {
      return sendspinState.trackProgress;
    }
    setCorrectionMode = vi.fn();
    // Like the SDK, each setter reports the full player state synchronously.
    setMuted = (muted: boolean) => {
      mockSendspinSetMuted(muted);
      sendspinState.lastOptions?.onStateChange?.({ ...this.state, muted });
    };
    setVolume = (volume: number) => {
      mockSendspinSetVolume(volume);
      sendspinState.lastOptions?.onStateChange?.({ ...this.state, volume });
    };
    unlock = mockSendspinUnlock;
  },
}));

type ActionHandler = ((details: MediaSessionActionDetails) => void) | null;

const handlers = new Map<MediaSessionAction, ActionHandler>();
const mediaSession = {
  metadata: {} as MediaMetadata | null,
  playbackState: "playing" as MediaSessionPlaybackState,
  setActionHandler: vi.fn(
    (action: MediaSessionAction, handler: ActionHandler) => {
      handlers.set(action, handler);
    },
  ),
  setPositionState: vi.fn(),
};

const actions: MediaSessionAction[] = [
  "play",
  "pause",
  "nexttrack",
  "previoustrack",
  "seekto",
  "seekforward",
  "seekbackward",
];

// epoch seconds the fake clock starts at; timestamps below are relative to this
const ANCHOR = 1_700_000_000;

describe("SendspinPlayer MediaSession", () => {
  beforeEach(() => {
    authState.guest = null;
    authState.dashboardViewer = false;
    handlers.clear();
    mediaSession.metadata = {} as MediaMetadata;
    mediaSession.playbackState = "playing";
    mediaSession.setActionHandler.mockClear();
    mediaSession.setActionHandler.mockImplementation((action, handler) => {
      handlers.set(action, handler);
    });
    mediaSession.setPositionState.mockClear();
    mockPrepareSendspinSession.mockReset();
    mockPrepareSendspinSession.mockReturnValue(new Promise(() => {}));
    mockUseMediaBrowserMetaData.mockClear();
    mockPlayerCommandNext.mockReset();
    mockPlayerCommandPause.mockReset();
    mockPlayerCommandPlay.mockReset();
    mockPlayerCommandPrevious.mockReset();
    mockPlayerCommandSeek.mockReset();
    mockRegisterWebPlayerAudioUnlock.mockClear();
    mockSendCommand.mockReset();
    mockSendCommand.mockResolvedValue(undefined);
    mockSendspinConnect.mockReset();
    mockSendspinConnect.mockResolvedValue(undefined);
    mockSendspinDestroy.mockReset();
    mockSendspinSetMuted.mockReset();
    mockSendspinSetVolume.mockReset();
    webPlayerOutput.muted = false;
    sendspinState.restoredMuted = false;
    sendspinState.pairingToken = "SP:0TESTTOKEN";
    sendspinState.trackProgress = null;
    sendspinState.lastOptions = null;
    mockSendspinUnlock.mockReset();
    mockSendspinUnlock.mockResolvedValue(undefined);
    webPlayer.interacted = false;
    webPlayer.browserControlsMode = BrowserMediaControlsMode.WEB_PLAYER;
    webPlayer.mode = WebPlayerMode.SENDSPIN_ONLY;
    webPlayer.tabMode = WebPlayerMode.SENDSPIN_ONLY;
    if (routeState.current) routeState.current.meta = {};
    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: mediaSession,
    });
    vi.stubGlobal("localStorage", createStorage());
    apiMock.players = {
      "web-player": {
        player_id: "web-player",
        playback_state: PlaybackState.PLAYING,
        active_source: "queue",
        group_members: [],
      },
    };
    apiMock.queues = { queue: { queue_id: "queue", active: true, items: 1 } };
    apiMock.queueElapsedTime = { queue: { elapsed_time: 30 } };
    storeMock.activePlayer = {
      player_id: "active-player",
      playback_state: PlaybackState.PLAYING,
      group_members: [],
    };
    storeMock.currentUser = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(["party", "music_quiz"] as const)(
    "keeps %s guests receive-only",
    (guest) => {
      authState.guest = guest;
      seedStaleMediaSession();

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });

      expect(mediaSession.metadata).toBeNull();
      expect(mediaSession.playbackState).toBe("none");
      expect(mediaSession.setPositionState).toHaveBeenCalledWith();
      expect(mockUseMediaBrowserMetaData).not.toHaveBeenCalled();
      expect(actions.every((action) => handlers.get(action) === null)).toBe(
        true,
      );

      invokeAllActions();
      expectPlayerCommandsNotCalled();
      wrapper.unmount();
    },
  );

  it("keeps Sendspin audio hidden behind custom controls", () => {
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });

    const audioElements = wrapper.findAll("audio");
    expect(audioElements).toHaveLength(2);
    expect(
      audioElements.every((audio) => !("controls" in audio.attributes())),
    ).toBe(true);
    wrapper.unmount();
  });

  it("unlocks iOS audio once the Sendspin player is ready", async () => {
    let resolvePrepare!: () => void;
    mockPrepareSendspinSession.mockReturnValue(
      new Promise<void>((resolve) => {
        resolvePrepare = resolve;
      }),
    );
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    const unlockAudio = getAudioUnlockHandler();

    expect(unlockAudio()).toBe(false);
    expect(mockSendspinUnlock).not.toHaveBeenCalled();

    resolvePrepare();
    await flushPromises();

    await expect(unlockAudio()).resolves.toBe(true);
    expect(mockSendspinUnlock).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it("hands the server its pairing token once connected", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    expect(mockSendCommand).toHaveBeenCalledWith(
      "sendspin/pair_web_player",
      { pairing_token: "SP:0TESTTOKEN" },
      { suppressGlobalError: true },
    );
    wrapper.unmount();
  });

  it("registers under the name of the signed-in user", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    storeMock.currentUser = user({ display_name: "Marcel" });
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    expect(mockGetWebPlayerName).toHaveBeenCalledWith(storeMock.currentUser);
    expect(sendspinState.lastOptions?.clientName).toBe("Browser");
    wrapper.unmount();
  });

  it.each([
    ["a party guest", () => (authState.guest = "party")],
    ["a music quiz guest", () => (authState.guest = "music_quiz")],
    ["a dashboard viewer", () => (authState.dashboardViewer = true)],
  ])("registers without an owner name for %s", async (_label, signIn) => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    storeMock.currentUser = user({ display_name: "Party Guest" });
    signIn();
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    expect(mockGetWebPlayerName).toHaveBeenCalledWith(undefined);
    wrapper.unmount();
  });

  it("re-pairs after the sendspin transport reconnects on its own", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();
    mockSendCommand.mockClear();

    // The server may have dropped the pairing while we were away (guest
    // pairings are removed on disconnect), so a reconnect pairs again.
    sendspinState.lastOptions?.reconnect?.onReconnected?.();

    expect(mockSendCommand).toHaveBeenCalledWith(
      "sendspin/pair_web_player",
      { pairing_token: "SP:0TESTTOKEN" },
      { suppressGlobalError: true },
    );
    wrapper.unmount();
  });

  it("registers its playback clock while mounted", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    expect(hasPlayerClock("web-player")).toBe(true);
    sendspinState.trackProgress = { positionMs: 4250 };
    expect(resolvePlayerClock("web-player")).toBe(4.25);
    sendspinState.trackProgress = null;
    expect(resolvePlayerClock("web-player")).toBeUndefined();

    wrapper.unmount();
    expect(hasPlayerClock("web-player")).toBe(false);
    expect(resolvePlayerClock("web-player")).toBeUndefined();
  });

  it("keeps the player registered while another tab takes over playback", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    // Only this tab steps back; the browser still wants a player.
    webPlayer.tabMode = WebPlayerMode.CONTROLS_ONLY;
    wrapper.unmount();

    expect(mockSendspinDestroy).toHaveBeenCalledWith("restart");
  });

  it("unregisters the player once this browser wants none", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    webPlayer.mode = WebPlayerMode.CONTROLS_ONLY;
    webPlayer.tabMode = WebPlayerMode.CONTROLS_ONLY;
    wrapper.unmount();

    expect(mockSendspinDestroy).toHaveBeenCalledWith("user_request");
  });

  it("does not connect a player when unmounted while the session is prepared", async () => {
    let resolvePrepare!: () => void;
    mockPrepareSendspinSession.mockReturnValue(
      new Promise<void>((resolve) => {
        resolvePrepare = resolve;
      }),
    );
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });

    wrapper.unmount();
    resolvePrepare();
    await flushPromises();

    // A player connected here would never be disconnected again.
    expect(mockSendspinConnect).not.toHaveBeenCalled();
  });

  it("starts the player at the volume this browser last used", async () => {
    localStorage.setItem("frontend.settings.sendspin_volume", "35");
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    expect(mockSendspinSetVolume).toHaveBeenCalledWith(35);
    // before connecting, so the server never hears the default volume
    expect(mockSendspinSetVolume.mock.invocationCallOrder[0]).toBeLessThan(
      mockSendspinConnect.mock.invocationCallOrder[0],
    );
    wrapper.unmount();
  });

  it.each([
    { saved: null, volume: 100 },
    { saved: "not a number", volume: 100 },
    { saved: "250", volume: 100 },
    { saved: "-5", volume: 0 },
  ])(
    "starts at $volume when the saved volume is $saved",
    async ({ saved, volume }) => {
      if (saved !== null) {
        localStorage.setItem("frontend.settings.sendspin_volume", saved);
      }
      mockPrepareSendspinSession.mockResolvedValue(undefined);
      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      await flushPromises();

      expect(mockSendspinSetVolume).toHaveBeenCalledWith(volume);
      wrapper.unmount();
    },
  );

  it("remembers volume changes for the next session", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    sendspinState.lastOptions?.onStateChange?.({
      isPlaying: true,
      volume: 20,
      muted: false,
      playerState: "synchronized",
    });
    await nextTick();

    expect(localStorage.getItem("frontend.settings.sendspin_volume")).toBe(
      "20",
    );
    wrapper.unmount();
  });

  it("applies a mute set before the player connects", async () => {
    webPlayerOutput.muted = true;
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    expect(mockSendspinSetMuted).toHaveBeenCalledWith(true);
    expect(mockSendspinSetMuted.mock.invocationCallOrder[0]).toBeLessThan(
      mockSendspinConnect.mock.invocationCallOrder[0],
    );
    expect(webPlayerOutput.muted).toBe(true);
    wrapper.unmount();
  });

  it("keeps the mute the player restores on start", async () => {
    sendspinState.restoredMuted = true;
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    expect(mockSendspinSetMuted).not.toHaveBeenCalledWith(false);
    expect(webPlayerOutput.muted).toBe(true);
    wrapper.unmount();
  });

  it("unmutes when the volume is changed while muted", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();
    webPlayerOutput.muted = true;
    await nextTick();
    mockSendspinSetMuted.mockClear();

    webPlayerOutput.volume = 40;
    webPlayerOutput.muted = false;
    await nextTick();

    expect(mockSendspinSetVolume).toHaveBeenLastCalledWith(40);
    expect(mockSendspinSetMuted).toHaveBeenLastCalledWith(false);
    expect(webPlayerOutput.muted).toBe(false);
    wrapper.unmount();
  });

  it("passes shared volume and mute changes to the player", async () => {
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();
    mockSendspinSetVolume.mockClear();
    mockSendspinSetMuted.mockClear();

    webPlayerOutput.volume = 30;
    webPlayerOutput.muted = true;
    await nextTick();

    expect(mockSendspinSetVolume).toHaveBeenCalledWith(30);
    expect(mockSendspinSetMuted).toHaveBeenCalledWith(true);
    expect(localStorage.getItem("frontend.settings.sendspin_volume")).toBe(
      "30",
    );
    wrapper.unmount();
  });

  it("skips pairing when the client has no pairing token", async () => {
    sendspinState.pairingToken = null;
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    expect(mockSendCommand).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("reports and logs rejected iOS audio unlocks", async () => {
    const error = new Error("unlock failed");
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    mockSendspinUnlock.mockRejectedValue(error);
    const debugSpy = vi.spyOn(console, "debug").mockImplementation(() => {});
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();

    await expect(getAudioUnlockHandler()()).resolves.toBe(false);

    expect(debugSpy).toHaveBeenCalledWith(
      "Sendspin: failed to prime audio for listen-in",
      error,
    );
    wrapper.unmount();
  });

  it("clears stale guest state again when the player mode changes", async () => {
    authState.guest = "music_quiz";
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    seedStaleMediaSession();

    webPlayer.tabMode = WebPlayerMode.SENDSPIN_WITH_CONTROLS;
    await nextTick();

    expect(mediaSession.metadata).toBeNull();
    expect(mediaSession.playbackState).toBe("none");
    expect(actions.every((action) => handlers.get(action) === null)).toBe(true);
    invokeAllActions();
    expectPlayerCommandsNotCalled();
    wrapper.unmount();
  });

  it("disables controls while a signed-in user plays along", async () => {
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    seedStaleMediaSession();

    if (routeState.current) {
      routeState.current.meta = { disableMediaSession: true };
    }
    await nextTick();

    expect(mediaSession.metadata).toBeNull();
    expect(mediaSession.playbackState).toBe("none");
    expect(actions.every((action) => handlers.get(action) === null)).toBe(true);
    invokeAllActions();
    expectPlayerCommandsNotCalled();

    if (routeState.current) routeState.current.meta = {};
    await nextTick();

    expect(mockUseMediaBrowserMetaData).toHaveBeenCalledTimes(2);
    invokeAction("play");
    expect(mockPlayerCommandPlay).toHaveBeenCalledWith("web-player");
    wrapper.unmount();
  });

  it("does not enable controls without MediaSession support", async () => {
    if (routeState.current) {
      routeState.current.meta = { disableMediaSession: true };
    }
    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: undefined,
    });
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });

    if (routeState.current) routeState.current.meta = {};
    await nextTick();

    expect(mockUseMediaBrowserMetaData).not.toHaveBeenCalled();
    expectPlayerCommandsNotCalled();
    wrapper.unmount();
  });

  it.each(["party", "music_quiz"] as const)(
    "does not require MediaSession for %s guests",
    async (guest) => {
      authState.guest = guest;
      Object.defineProperty(navigator, "mediaSession", {
        configurable: true,
        value: undefined,
      });

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      webPlayer.tabMode = WebPlayerMode.SENDSPIN_WITH_CONTROLS;
      await nextTick();

      wrapper.unmount();
      expectPlayerCommandsNotCalled();
    },
  );

  it("registers existing controls for normal users", () => {
    vi.useFakeTimers();
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });

    invokeAction("play");
    invokeAction("pause");
    invokeAction("nexttrack");
    invokeAction("previoustrack");
    invokeAction("seekto", { seekTime: 12.6 });
    vi.advanceTimersByTime(250);

    expect(mockUseMediaBrowserMetaData).toHaveBeenCalledWith("web-player");
    expect(mockPlayerCommandPlay).toHaveBeenCalledWith("web-player");
    expect(mockPlayerCommandPause).toHaveBeenCalledWith("web-player");
    expect(mockPlayerCommandNext).toHaveBeenCalledWith("web-player");
    expect(mockPlayerCommandPrevious).toHaveBeenCalledWith("web-player");
    expect(mockPlayerCommandSeek).toHaveBeenCalledWith("web-player", 13);

    wrapper.unmount();
    expect(actions.every((action) => handlers.get(action) === null)).toBe(true);
  });

  it("ignores play while the web player's queue is empty", () => {
    apiMock.players["web-player"].playback_state = PlaybackState.IDLE;
    apiMock.queues.queue.items = 0;

    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    invokeAction("play");

    expect(mockPlayerCommandPlay).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("reports no state while the web player is missing from the server", () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    webPlayer.interacted = true;
    // api.disconnect() clears the players while the component stays mounted
    delete apiMock.players["web-player"];

    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });

    expect(mediaSession.playbackState).toBe("none");
    wrapper.unmount();
  });

  it("limits built-in-only controls to the web player", () => {
    webPlayer.browserControlsMode = BrowserMediaControlsMode.WEB_PLAYER;
    apiMock.players["web-player"].playback_state = PlaybackState.PAUSED;

    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    invokeAction("play");

    expect(mockUseMediaBrowserMetaData).toHaveBeenCalledWith("web-player");
    expect(mockPlayerCommandPlay).toHaveBeenCalledWith("web-player");
    wrapper.unmount();
  });

  it("reports the web player paused while its stream is still open", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    mockPrepareSendspinSession.mockResolvedValue(undefined);
    webPlayer.interacted = true;
    apiMock.players["web-player"].playback_state = PlaybackState.PAUSED;

    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await flushPromises();
    // The library only drops isPlaying on stream/end, which a pause does not send.
    sendspinState.lastOptions?.onStateChange?.({
      isPlaying: true,
      volume: 100,
      muted: false,
      playerState: "synchronized",
    });
    await nextTick();

    expect(mediaSession.playbackState).toBe("paused");
    wrapper.unmount();
  });

  it("targets the selected player when that mode is enabled", () => {
    webPlayer.browserControlsMode = BrowserMediaControlsMode.ACTIVE_PLAYER;
    apiMock.players["active-player"] = storeMock.activePlayer!;

    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    invokeAction("play");

    expect(mockUseMediaBrowserMetaData).toHaveBeenCalledWith(undefined);
    expect(mockPlayerCommandPlay).toHaveBeenCalledWith("active-player");
    wrapper.unmount();
  });

  it("starts selected-player controls when their mode becomes active", async () => {
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue();
    webPlayer.interacted = true;
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    playSpy.mockClear();

    webPlayer.browserControlsMode = BrowserMediaControlsMode.ACTIVE_PLAYER;
    await nextTick();

    expect(playSpy).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it("starts selected-player controls after the first interaction", async () => {
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue();
    webPlayer.browserControlsMode = BrowserMediaControlsMode.ACTIVE_PLAYER;
    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });
    playSpy.mockClear();

    webPlayer.interacted = true;
    await nextTick();

    expect(playSpy).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it("clears media controls when they are disabled", () => {
    webPlayer.browserControlsMode = BrowserMediaControlsMode.DISABLED;
    seedStaleMediaSession();

    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });

    expect(mockUseMediaBrowserMetaData).not.toHaveBeenCalled();
    expect(mediaSession.metadata).toBeNull();
    expect(actions.every((action) => handlers.get(action) === null)).toBe(true);
    invokeAllActions();
    expectPlayerCommandsNotCalled();
    wrapper.unmount();
  });

  it("continues clearing actions when an action is unsupported", () => {
    authState.guest = "party";
    mediaSession.setActionHandler.mockImplementation((action, handler) => {
      if (action === "seekforward") {
        throw new DOMException("Unsupported", "NotSupportedError");
      }
      handlers.set(action, handler);
    });

    const wrapper = mount(SendspinPlayer, {
      props: { playerId: "web-player" },
    });

    expect(handlers.get("seekbackward")).toBeNull();
    wrapper.unmount();
  });

  // Registering seekforward/seekbackward is skipped on iOS/Mac (see
  // registerMediaSessionActionHandlers), so these override the file-wide
  // "iPhone" user agent to exercise the handlers.
  describe("seekforward/seekbackward extrapolation", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(ANCHOR * 1000);
      Object.defineProperty(navigator, "userAgent", {
        configurable: true,
        value: "Android",
      });
    });

    afterEach(() => {
      Object.defineProperty(navigator, "userAgent", {
        configurable: true,
        value: "iPhone",
      });
    });

    it("seeks forward from the extrapolated (displayed) position at 2x speed", () => {
      seedPlayingQueue({ elapsed_time: 30, secondsAgo: 3, playback_speed: 2 });

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      invokeAction("seekforward", { seekOffset: 10 });

      // Displayed position is 30 + 3s * 2x = 36, so a +10s skip lands on 46;
      // the raw stored position would give 40.
      expect(mockPlayerCommandSeek).toHaveBeenCalledWith("web-player", 46);
      wrapper.unmount();
    });

    it("seeks backward from the extrapolated (displayed) position at 2x speed", () => {
      seedPlayingQueue({ elapsed_time: 30, secondsAgo: 3, playback_speed: 2 });

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      invokeAction("seekbackward", { seekOffset: 10 });

      expect(mockPlayerCommandSeek).toHaveBeenCalledWith("web-player", 26);
      wrapper.unmount();
    });

    it("clamps seekbackward at 0 instead of going negative", () => {
      seedPlayingQueue({ elapsed_time: 2, secondsAgo: 1, playback_speed: 2 });

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      invokeAction("seekbackward", { seekOffset: 10 });

      // Displayed position is 2 + 1s * 2x = 4; 4 - 10 would go negative.
      expect(mockPlayerCommandSeek).toHaveBeenCalledWith("web-player", 0);
      wrapper.unmount();
    });

    it("chains repeated seekforward presses off the previous target instead of re-resolving", () => {
      seedPlayingQueue({ elapsed_time: 30, secondsAgo: 3, playback_speed: 2 });

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      invokeAction("seekforward", { seekOffset: 10 });
      expect(mockPlayerCommandSeek).toHaveBeenLastCalledWith("web-player", 46);

      // Resolving the position again instead of chaining would land on 16 here.
      apiMock.queueElapsedTime.queue.elapsed_time = 0;
      invokeAction("seekforward", { seekOffset: 10 });
      expect(mockPlayerCommandSeek).toHaveBeenLastCalledWith("web-player", 56);

      wrapper.unmount();
    });

    it("resolves the position again once the chained seek position expires", () => {
      seedPlayingQueue({ elapsed_time: 30, secondsAgo: 3, playback_speed: 2 });

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      invokeAction("seekforward", { seekOffset: 10 });
      expect(mockPlayerCommandSeek).toHaveBeenLastCalledWith("web-player", 46);

      vi.advanceTimersByTime(2000);

      // Displayed position is now 30 + 5s * 2x = 40, so the skip lands on 50;
      // chaining off the previous target would give 56.
      invokeAction("seekforward", { seekOffset: 10 });
      expect(mockPlayerCommandSeek).toHaveBeenLastCalledWith("web-player", 50);

      wrapper.unmount();
    });

    it("seeks relative to the target player, not the active player", () => {
      // The web player is listening in at 36s while the selected player, whose
      // metadata the media session would otherwise follow, sits at 500s.
      seedPlayingQueue({ elapsed_time: 30, secondsAgo: 3, playback_speed: 2 });
      apiMock.players["active-player"] = {
        player_id: "active-player",
        playback_state: PlaybackState.PLAYING,
        active_source: "other-queue",
        group_members: [],
      };
      apiMock.queues["other-queue"] = {
        queue_id: "other-queue",
        state: PlaybackState.PLAYING,
        active: true,
      };
      apiMock.queueElapsedTime["other-queue"] = {
        elapsed_time: 500,
        elapsed_time_last_updated: ANCHOR,
      };
      storeMock.activePlayer = apiMock.players["active-player"];

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      invokeAction("seekforward", { seekOffset: 10 });

      // The active player's position would give 510.
      expect(mockPlayerCommandSeek).toHaveBeenCalledWith("web-player", 46);
      wrapper.unmount();
    });

    it("does not seek when no timing source is available", () => {
      apiMock.queues = {};
      apiMock.queueElapsedTime = {};

      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      invokeAction("seekforward", { seekOffset: 10 });
      invokeAction("seekbackward", { seekOffset: 10 });

      expect(mockPlayerCommandSeek).not.toHaveBeenCalled();
      wrapper.unmount();
    });

    it("seeks to the start for a seekto of 0", () => {
      const wrapper = mount(SendspinPlayer, {
        props: { playerId: "web-player" },
      });
      invokeAction("seekto", { seekTime: 0 });

      expect(mockPlayerCommandSeek).toHaveBeenCalledWith("web-player", 0);
      wrapper.unmount();
    });
  });
});

function getAudioUnlockHandler(): WebPlayerAudioUnlock {
  const handler = mockRegisterWebPlayerAudioUnlock.mock.calls.at(-1)?.[0];
  if (!handler) throw new Error("Audio unlock handler was not registered");
  return handler;
}

/**
 * Set the queue the web player is attached to playing at the given position.
 */
function seedPlayingQueue(timing: {
  elapsed_time: number;
  secondsAgo: number;
  playback_speed: number;
}): void {
  apiMock.queues.queue = {
    queue_id: "queue",
    state: PlaybackState.PLAYING,
    active: true,
    items: 1,
    current_item: {
      extra_attributes: { playback_speed: timing.playback_speed },
    },
  };
  apiMock.queueElapsedTime.queue = {
    elapsed_time: timing.elapsed_time,
    elapsed_time_last_updated: ANCHOR - timing.secondsAgo,
  };
}

function seedStaleMediaSession(): void {
  mediaSession.metadata = {} as MediaMetadata;
  mediaSession.playbackState = "playing";
  for (const action of actions) {
    handlers.set(action, () => {
      mockPlayerCommandPlay("stale-player");
    });
  }
}

function invokeAction(
  action: MediaSessionAction,
  details: Partial<MediaSessionActionDetails> = {},
): void {
  handlers.get(action)?.({
    action,
    ...details,
  } as MediaSessionActionDetails);
}

function invokeAllActions(): void {
  for (const action of actions) invokeAction(action);
}

// isMobileOutput is read once at import, so the desktop variant of the
// component needs a fresh import under a desktop user agent.
describe("SendspinPlayer silent audio on desktop", () => {
  let DesktopSendspinPlayer: typeof SendspinPlayer;
  let desktopWebPlayer: typeof webPlayer;

  beforeAll(async () => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "Macintosh",
    });
    vi.resetModules();
    DesktopSendspinPlayer = (await import("@/components/SendspinPlayer.vue"))
      .default;
    desktopWebPlayer = (await import("@/plugins/web_player")).webPlayer;
  });

  afterAll(() => {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: "iPhone",
    });
  });

  beforeEach(() => {
    authState.guest = null;
    mockPrepareSendspinSession.mockReset();
    mockPrepareSendspinSession.mockReturnValue(new Promise(() => {}));
    mockUseMediaBrowserMetaData.mockClear();
    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: mediaSession,
    });
    vi.stubGlobal("localStorage", createStorage());
    apiMock.players = {
      "web-player": {
        player_id: "web-player",
        playback_state: PlaybackState.PLAYING,
        active_source: "queue",
        group_members: [],
      },
    };
    apiMock.queues = { queue: { queue_id: "queue", active: true, items: 1 } };
    desktopWebPlayer.interacted = true;
    desktopWebPlayer.browserControlsMode = BrowserMediaControlsMode.WEB_PLAYER;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("backs the web player's media session with the silent audio", async () => {
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue();

    const wrapper = mount(DesktopSendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await nextTick();

    expect(playSpy).toHaveBeenCalled();
    wrapper.unmount();
  });

  it("keeps the silent audio paused when mounted while paused", async () => {
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue();
    apiMock.players["web-player"].playback_state = PlaybackState.PAUSED;

    const wrapper = mount(DesktopSendspinPlayer, {
      props: { playerId: "web-player" },
    });
    await nextTick();

    expect(playSpy).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

function expectPlayerCommandsNotCalled(): void {
  expect(mockPlayerCommandPlay).not.toHaveBeenCalled();
  expect(mockPlayerCommandPause).not.toHaveBeenCalled();
  expect(mockPlayerCommandNext).not.toHaveBeenCalled();
  expect(mockPlayerCommandPrevious).not.toHaveBeenCalled();
  expect(mockPlayerCommandSeek).not.toHaveBeenCalled();
}

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}
