import {
  cleanupCompanionIntegration,
  executeCompanionPlayPlaylist,
  executeCompanionVolume,
  hasCompanionSettings,
  initializeCompanionIntegration,
  listCompanionAudioInputs,
  openCompanionSettings,
  NowPlaying,
  openCompanionSignIn,
  startCompanionCapture,
  startCompanionSignInListener,
  stopCompanionCapture,
  stopCompanionSignInListener,
  waitForCompanionSignIn,
} from "@/plugins/companion";
import {
  type MediaItemType,
  PlaybackState,
  PlayerFeature,
  PlayerType,
  type Playlist,
} from "@/plugins/api/interfaces";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { playlist } from "../fixtures/playlist";
import { track } from "../fixtures/track";

// Only the fields the companion payload and the timing resolver actually read.
interface MockQueue {
  queue_id: string;
  state?: PlaybackState;
  active?: boolean;
  current_item?: { extra_attributes?: { playback_speed?: number } };
}

interface MockPlayer {
  player_id: string;
  available?: boolean;
  powered?: boolean;
  supported_features?: PlayerFeature[];
  volume_level?: number | null;
  volume_control?: string;
  group_volume?: number | null;
  group_members?: string[];
  type?: PlayerType;
  name?: string;
  active_source?: string;
  playback_state?: PlaybackState;
  elapsed_time?: number;
  elapsed_time_last_updated?: number;
  current_media?: {
    uri?: string;
    title?: string;
    artist?: string;
    album?: string;
    duration?: number;
    elapsed_time?: number;
    elapsed_time_last_updated?: number;
  };
}

// Both have to be reactive for the now-playing watcher to fire on changes, the
// same way the real store and api expose their state.
const { apiMock, storeMock } = await vi.hoisted(async () => {
  const { reactive } = await import("vue");
  return {
    apiMock: reactive({
      isRemoteConnection: { value: false },
      players: {} as Record<string, MockPlayer>,
      getPlayer: vi
        .fn()
        .mockImplementation(async (playerId: string) =>
          storeMock.activePlayer?.player_id === playerId
            ? storeMock.activePlayer
            : undefined,
        ),
      playerCommandVolumeSet: vi.fn().mockResolvedValue(undefined),
      playerCommandVolumeUp: vi.fn().mockResolvedValue(undefined),
      playerCommandVolumeDown: vi.fn().mockResolvedValue(undefined),
      playerCommandGroupVolume: vi.fn().mockResolvedValue(undefined),
      playerCommandGroupVolumeUp: vi.fn().mockResolvedValue(undefined),
      playerCommandGroupVolumeDown: vi.fn().mockResolvedValue(undefined),
      getLibraryPlaylists: vi.fn<(...args: unknown[]) => Promise<Playlist[]>>(),
      getItemByUri: vi.fn<(uri: string) => Promise<MediaItemType>>(),
      playMedia: vi.fn<(...args: unknown[]) => Promise<void>>(),
      queues: {} as Record<string, MockQueue>,
      queueElapsedTime: {} as Record<
        string,
        { elapsed_time?: number; elapsed_time_last_updated?: number }
      >,
    }),
    storeMock: reactive({
      activePlayer: undefined as MockPlayer | undefined,
      companionPlayerId: undefined as string | undefined,
    }),
  };
});

vi.mock("@/plugins/api", () => ({
  default: apiMock,
  api: apiMock,
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

// epoch seconds the fake clock starts at; timestamps below are relative to this
const NOW = 1_700_000_000;

const PLAYER_ID = "p1";

const invoke = vi.fn().mockResolvedValue(undefined);

/**
 * Seed a queue and point the active player at it.
 *
 * The queue is reached through the player's `active_source`, so a queue on its
 * own is invisible to the timing resolver.
 */
function seedQueue(queue: MockQueue): void {
  apiMock.queues[queue.queue_id] = queue;
  storeMock.activePlayer = {
    ...storeMock.activePlayer,
    player_id: PLAYER_ID,
    active_source: queue.queue_id,
  };
}

/** Seed the active player's own fields, keeping any queue already seeded. */
function seedPlayer(player: Omit<MockPlayer, "player_id">): void {
  storeMock.activePlayer = {
    ...storeMock.activePlayer,
    player_id: PLAYER_ID,
    ...player,
  };
  apiMock.players[PLAYER_ID] = storeMock.activePlayer!;
}

/** Every now-playing payload pushed to the companion app, in order. */
function nowPlayingPushes(): NowPlaying[] {
  return invoke.mock.calls
    .filter((call) => call[0] === "update_now_playing")
    .map((call) => call[1].nowPlaying);
}

/** The most recent now-playing payload pushed to the companion app. */
function lastNowPlaying(): NowPlaying {
  const pushes = nowPlayingPushes();
  expect(pushes.length).toBeGreaterThan(0);
  return pushes[pushes.length - 1];
}

/**
 * Let the window in which a push waits for the rest of a change elapse, moving
 * the clock along with it the way real time would.
 *
 * Comfortably longer than the watcher's own window, which the positions expected
 * below therefore round away rather than depend on.
 */
async function settlePush(): Promise<void> {
  await vi.advanceTimersByTimeAsync(500);
}

/** Start the integration and let its first push go out. */
async function initializeAndSettle(): Promise<void> {
  await initializeCompanionIntegration("");
  await settlePush();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW * 1000);
  apiMock.players = {};
  apiMock.queues = {};
  apiMock.queueElapsedTime = {};
  storeMock.activePlayer = undefined;
  apiMock.getPlayer.mockClear();
  apiMock.playerCommandVolumeSet.mockClear();
  apiMock.playerCommandVolumeUp.mockClear();
  apiMock.playerCommandVolumeDown.mockClear();
  apiMock.playerCommandGroupVolume.mockClear();
  apiMock.playerCommandGroupVolumeUp.mockClear();
  apiMock.playerCommandGroupVolumeDown.mockClear();
  apiMock.getLibraryPlaylists.mockReset().mockResolvedValue([]);
  apiMock.getItemByUri.mockReset();
  apiMock.playMedia.mockReset().mockResolvedValue(undefined);
  invoke.mockClear();
  window.__COMPANION__ = { invoke };
});

afterEach(() => {
  cleanupCompanionIntegration();
  delete window.__COMPANION__;
  vi.useRealTimers();
});

describe("companion settings", () => {
  it("opens local settings only when advertised by the companion", async () => {
    const native = vi
      .fn()
      .mockImplementation(async (command: string) =>
        command === "companion_ready" ? { hasSettingsScreen: true } : null,
      );
    window.__COMPANION__ = { invoke: native };
    await initializeCompanionIntegration("");
    expect(hasCompanionSettings.value).toBe(true);
    await openCompanionSettings();
    expect(native).toHaveBeenCalledWith("open_companion_settings");
    cleanupCompanionIntegration();
    expect(hasCompanionSettings.value).toBe(false);
  });

  it("keeps settings hidden for a companion without capabilities", async () => {
    await initializeCompanionIntegration("");
    expect(hasCompanionSettings.value).toBe(false);
    await expect(openCompanionSettings()).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalledWith("open_companion_settings");
  });
});

describe("a sign-in in the system browser", () => {
  const returnUrl = "http://127.0.0.1:50123/auth/callback";

  it("gives the address the desktop app listens on", async () => {
    invoke.mockResolvedValueOnce(returnUrl);

    expect(await startCompanionSignInListener()).toBe(returnUrl);
    expect(invoke).toHaveBeenCalledExactlyOnceWith("start_sign_in_listener");
  });

  it.each([
    "Command start_sign_in_listener not found",
    "Command start_sign_in_listener not allowed by ACL",
  ])("is not possible when an older app answers %s", async (answer) => {
    invoke.mockRejectedValueOnce(answer);

    expect(await startCompanionSignInListener()).toBeNull();
  });

  it("is not possible when the app gives no address", async () => {
    invoke.mockResolvedValueOnce(undefined);

    expect(await startCompanionSignInListener()).toBeNull();
  });

  it("is not possible when the app never answers", async () => {
    invoke.mockReturnValueOnce(new Promise(() => {}));
    const started = startCompanionSignInListener();

    await vi.advanceTimersByTimeAsync(3000);

    expect(await started).toBeNull();
  });

  it("is not possible in a browser", async () => {
    delete window.__COMPANION__;

    expect(await startCompanionSignInListener()).toBeNull();
    await expect(openCompanionSignIn("https://a")).rejects.toThrow();
    expect(await waitForCompanionSignIn(returnUrl)).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("names the arguments as the app expects them", async () => {
    const answer = {
      state: "w.1",
      code: "the-code",
      error: null,
      error_description: null,
    };
    await openCompanionSignIn("https://id.example.com/authorize");
    invoke.mockResolvedValueOnce(answer);

    expect(await waitForCompanionSignIn(returnUrl)).toEqual(answer);
    await stopCompanionSignInListener(returnUrl);

    expect(invoke.mock.calls).toEqual([
      ["open_sign_in_page", { url: "https://id.example.com/authorize" }],
      ["wait_for_sign_in_return", { returnUrl }],
      ["stop_sign_in_listener", { returnUrl }],
    ]);
  });
});

describe("companion room correction inputs", () => {
  const inputs = [
    {
      id: "umc202hd",
      name: "UMC202HD 192k",
      isDefault: true,
      channels: 2,
    },
  ];

  afterEach(() => {
    apiMock.isRemoteConnection.value = false;
  });

  it("lists the computer's inputs when the app answers", async () => {
    invoke.mockResolvedValueOnce(inputs);

    expect(await listCompanionAudioInputs()).toEqual(inputs);
    expect(invoke).toHaveBeenCalledWith("list_audio_inputs");
  });

  it.each([
    "Command list_audio_inputs not found",
    "Command list_audio_inputs not allowed by ACL",
  ])("offers no inputs when an older app answers %s", async (answer) => {
    invoke.mockRejectedValueOnce(answer);

    expect(await listCompanionAudioInputs()).toBeNull();
  });

  it("passes on that the app could not list its inputs", async () => {
    const failure = "Failed to enumerate audio inputs: device not found";
    invoke.mockRejectedValueOnce(failure);

    await expect(listCompanionAudioInputs()).rejects.toBe(failure);
  });

  it("offers no inputs over a remote connection", async () => {
    apiMock.isRemoteConnection.value = true;

    expect(await listCompanionAudioInputs()).toBeNull();
    expect(invoke).not.toHaveBeenCalledWith("list_audio_inputs");
  });

  it("names the session, the input and its channel as the app expects them", async () => {
    await startCompanionCapture("session-1", "usb-mic", 1);

    expect(invoke).toHaveBeenCalledWith("start_room_correction_capture", {
      sessionId: "session-1",
      deviceId: "usb-mic",
      channel: 1,
    });
  });

  it("passes on why the app could not record", async () => {
    invoke.mockRejectedValueOnce("Sample rate not supported");

    await expect(startCompanionCapture("session-1", "usb-mic", 0)).rejects.toBe(
      "Sample rate not supported",
    );
  });

  it("stops the app's recording of a session", async () => {
    await stopCompanionCapture("session-1");

    expect(invoke).toHaveBeenCalledWith("stop_room_correction_capture", {
      sessionId: "session-1",
    });
  });

  it("records and stops nothing outside the desktop app", async () => {
    delete window.__COMPANION__;

    await expect(stopCompanionCapture("session-1")).resolves.toBeUndefined();
    await expect(
      startCompanionCapture("session-1", "usb-mic", 0),
    ).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("companion selected-player volume", () => {
  function volumePlayer(
    player_id: string,
    volume_level: number | null = 42,
  ): MockPlayer {
    return {
      player_id,
      available: true,
      powered: true,
      supported_features: [PlayerFeature.VOLUME_SET],
      volume_level,
      group_members: [],
      type: PlayerType.PLAYER,
    };
  }

  it("uses the selected player at request time, not a delayed now-playing push", async () => {
    storeMock.activePlayer = volumePlayer("local", 23);
    await initializeAndSettle();
    expect(lastNowPlaying().player_id).toBe("local");
    storeMock.activePlayer = volumePlayer("remote", 71);
    expect(await executeCompanionVolume("get")).toBe(71);
    expect(apiMock.getPlayer).toHaveBeenCalledWith("remote");
    await executeCompanionVolume("set", 45);
    await executeCompanionVolume("up");
    await executeCompanionVolume("down");
    expect(apiMock.playerCommandVolumeSet).toHaveBeenCalledWith("remote", 45);
    expect(apiMock.playerCommandVolumeUp).toHaveBeenCalledWith("remote");
    expect(apiMock.playerCommandVolumeDown).toHaveBeenCalledWith("remote");
    expect(lastNowPlaying().player_id).toBe("local");
  });

  it("reads group volume even when the individual volume is null", async () => {
    storeMock.activePlayer = {
      ...volumePlayer("group", null),
      type: PlayerType.GROUP,
      group_members: ["child"],
      group_volume: 68,
    };
    expect(await executeCompanionVolume("get")).toBe(68);
    expect(apiMock.getPlayer).toHaveBeenCalledWith("group");
    apiMock.getPlayer.mockResolvedValueOnce({
      ...storeMock.activePlayer,
      volume_level: 25,
      group_volume: null,
    });
    await expect(executeCompanionVolume("get")).rejects.toThrow(
      "no available volume",
    );
  });

  it("reads the fresh group volume for a sync leader, not its own volume", async () => {
    storeMock.activePlayer = {
      ...volumePlayer("leader", 12),
      group_members: ["leader", "child"],
      group_volume: 15,
    };
    apiMock.getPlayer.mockResolvedValueOnce({
      ...storeMock.activePlayer,
      volume_level: 18,
      group_volume: 73,
    });
    expect(await executeCompanionVolume("get")).toBe(73);
  });

  it("routes set and adjustments to the group or individual commands", async () => {
    storeMock.activePlayer = {
      ...volumePlayer("leader", 12),
      group_members: ["leader", "child"],
      group_volume: 73,
    };
    await executeCompanionVolume("set", 55);
    await executeCompanionVolume("up");
    await executeCompanionVolume("down");
    expect(apiMock.playerCommandGroupVolume).toHaveBeenCalledWith("leader", 55);
    expect(apiMock.playerCommandGroupVolumeUp).toHaveBeenCalledWith("leader");
    expect(apiMock.playerCommandGroupVolumeDown).toHaveBeenCalledWith("leader");
    expect(apiMock.playerCommandVolumeSet).not.toHaveBeenCalled();
    expect(apiMock.playerCommandVolumeUp).not.toHaveBeenCalled();
    expect(apiMock.playerCommandVolumeDown).not.toHaveBeenCalled();

    storeMock.activePlayer = volumePlayer("solo", 32);
    expect(await executeCompanionVolume("get")).toBe(32);
    await executeCompanionVolume("set", 30);
    await executeCompanionVolume("up");
    await executeCompanionVolume("down");
    expect(apiMock.playerCommandVolumeSet).toHaveBeenCalledWith("solo", 30);
    expect(apiMock.playerCommandVolumeUp).toHaveBeenCalledWith("solo");
    expect(apiMock.playerCommandVolumeDown).toHaveBeenCalledWith("solo");
  });

  it("controls the group volume when only a member has a volume", async () => {
    storeMock.activePlayer = {
      ...volumePlayer("leader", null),
      supported_features: [PlayerFeature.VOLUME_MUTE],
      volume_control: "none",
      group_members: ["leader", "child"],
      group_volume: 45,
    };
    apiMock.players = {
      leader: storeMock.activePlayer,
      child: { ...volumePlayer("child", 45), volume_control: "native" },
    };

    expect(await executeCompanionVolume("get")).toBe(45);
    await executeCompanionVolume("set", 55);
    await executeCompanionVolume("up");
    await executeCompanionVolume("down");
    expect(apiMock.playerCommandGroupVolume).toHaveBeenCalledWith("leader", 55);
    expect(apiMock.playerCommandGroupVolumeUp).toHaveBeenCalledWith("leader");
    expect(apiMock.playerCommandGroupVolumeDown).toHaveBeenCalledWith("leader");
  });

  it("keeps the selected ID and fresh player's grouping while a read is pending", async () => {
    storeMock.activePlayer = volumePlayer("first", 20);
    let resolvePlayer!: (player: MockPlayer) => void;
    apiMock.getPlayer.mockImplementationOnce(
      () => new Promise<MockPlayer>((resolve) => (resolvePlayer = resolve)),
    );
    const result = executeCompanionVolume("get");
    storeMock.activePlayer = volumePlayer("second", 80);
    resolvePlayer({
      ...volumePlayer("first", null),
      group_members: ["first", "member"],
      group_volume: 47,
    });
    expect(await result).toBe(47);
    expect(apiMock.getPlayer).toHaveBeenCalledWith("first");
  });

  it("reports a rejected group set to the companion completion callback", async () => {
    storeMock.activePlayer = {
      ...volumePlayer("group", null),
      type: PlayerType.GROUP,
      group_members: ["child"],
      group_volume: 40,
    };
    apiMock.playerCommandGroupVolume.mockRejectedValueOnce(
      new Error("group set rejected"),
    );
    await initializeCompanionIntegration("");
    await window.__COMPANION_VOLUME_COMMAND__!("group-request", "set", 60);
    expect(invoke).toHaveBeenCalledWith("complete_applescript_volume", {
      requestId: "group-request",
      volume: null,
      error: "group set rejected",
    });
  });

  it("rejects missing/unsupported volume and invalid values without calling the API", async () => {
    await expect(executeCompanionVolume("get")).rejects.toThrow(
      "No selected player",
    );
    storeMock.activePlayer = volumePlayer("remote", null);
    await expect(executeCompanionVolume("get")).rejects.toThrow(
      "no available volume",
    );
    for (const value of [-1, 101, 3.5, NaN]) {
      await expect(executeCompanionVolume("set", value)).rejects.toThrow(
        "integer",
      );
    }
    storeMock.activePlayer.supported_features = [];
    await expect(executeCompanionVolume("up")).rejects.toThrow(
      "does not support",
    );
    expect(apiMock.playerCommandVolumeSet).not.toHaveBeenCalled();
  });

  it("reports API rejection and clears the bridge on disconnect", async () => {
    storeMock.activePlayer = volumePlayer("remote");
    apiMock.playerCommandVolumeSet.mockRejectedValueOnce(
      new Error("server rejected"),
    );
    await expect(executeCompanionVolume("set", 50)).rejects.toThrow(
      "server rejected",
    );
    await initializeCompanionIntegration("");
    expect(window.__COMPANION_VOLUME_COMMAND__).toBeTypeOf("function");
    await window.__COMPANION_VOLUME_COMMAND__!("request-17", "get");
    expect(invoke).toHaveBeenCalledWith("complete_applescript_volume", {
      requestId: "request-17",
      volume: 42,
      error: null,
    });
    storeMock.activePlayer = undefined;
    await window.__COMPANION_VOLUME_COMMAND__!("request-18", "get");
    expect(invoke).toHaveBeenCalledWith("complete_applescript_volume", {
      requestId: "request-18",
      volume: null,
      error: "No selected player",
    });
    cleanupCompanionIntegration();
    expect(window.__COMPANION_VOLUME_COMMAND__).toBeUndefined();
  });
});

describe("companion play playlist", () => {
  const TIMEOUT_MS = 90_000;
  // the clock is reset to NOW before each test
  const DEADLINE = NOW * 1000 + TIMEOUT_MS;
  const morning = playlist({ item_id: "1", name: "Morning" });

  beforeEach(() => {
    storeMock.activePlayer = { player_id: PLAYER_ID, available: true };
  });

  it("plays the library playlist with that name on the selected player", async () => {
    apiMock.getLibraryPlaylists.mockResolvedValue([
      playlist({ item_id: "2", name: "Morning run" }),
      morning,
    ]);
    await executeCompanionPlayPlaylist("morning", DEADLINE);
    expect(apiMock.playMedia).toHaveBeenCalledWith(morning.uri, undefined, {
      queue_id: PLAYER_ID,
    });
  });

  it("looks for the name beyond the first page of the library", async () => {
    const firstPage = Array.from({ length: 500 }, (_, index) =>
      playlist({ item_id: `other-${index}`, name: `Other ${index}` }),
    );
    apiMock.getLibraryPlaylists
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce([morning]);
    await executeCompanionPlayPlaylist("Morning", DEADLINE);
    expect(
      apiMock.getLibraryPlaylists.mock.calls.map((call) => call[3]),
    ).toEqual([0, 500]);
    expect(apiMock.playMedia).toHaveBeenCalledOnce();
  });

  it.each([
    "library://playlist/1",
    "https://open.spotify.com/playlist/37i9dQ",
    "spotify:playlist:37i9dQ",
  ])("plays the playlist URI %s without listing the library", async (uri) => {
    apiMock.getItemByUri.mockResolvedValue(morning);
    await executeCompanionPlayPlaylist(uri, DEADLINE);
    expect(apiMock.getItemByUri).toHaveBeenCalledWith(uri);
    expect(apiMock.getLibraryPlaylists).not.toHaveBeenCalled();
    expect(apiMock.playMedia).toHaveBeenCalledWith(morning.uri, undefined, {
      queue_id: PLAYER_ID,
    });
  });

  it("takes a name with colons for a name", async () => {
    const mix = playlist({ item_id: "5", name: "Mix:playlist:90s" });
    apiMock.getLibraryPlaylists.mockResolvedValue([mix]);
    await executeCompanionPlayPlaylist("mix:playlist:90s", DEADLINE);
    expect(apiMock.playMedia).toHaveBeenCalledOnce();
  });

  it("does not start playback once the companion app stopped waiting", async () => {
    apiMock.getLibraryPlaylists.mockImplementationOnce(async () => {
      await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
      return [morning];
    });
    await expect(
      executeCompanionPlayPlaylist("Morning", DEADLINE),
    ).rejects.toThrow("took too long");
    expect(apiMock.playMedia).not.toHaveBeenCalled();
  });

  it("keeps the player that was selected when the request began", async () => {
    let resolvePage!: (page: Playlist[]) => void;
    apiMock.getLibraryPlaylists.mockImplementationOnce(
      () => new Promise((resolve) => (resolvePage = resolve)),
    );
    const result = executeCompanionPlayPlaylist("Morning", DEADLINE);
    storeMock.activePlayer = { player_id: "other", available: true };
    resolvePage([morning]);
    await result;
    expect(apiMock.playMedia).toHaveBeenCalledWith(morning.uri, undefined, {
      queue_id: PLAYER_ID,
    });
  });

  it("plays nothing when the request does not name one playlist", async () => {
    const twin = playlist({ item_id: "9", name: "morning" });
    apiMock.getLibraryPlaylists.mockResolvedValue([morning, twin]);
    await expect(
      executeCompanionPlayPlaylist("Evening", DEADLINE),
    ).rejects.toThrow('Playlist "Evening" not found');
    await expect(
      executeCompanionPlayPlaylist("Morning", DEADLINE),
    ).rejects.toThrow(
      `More than one playlist is named "Morning", use a URI instead: ${morning.uri}, ${twin.uri}`,
    );
    const song = track();
    apiMock.getItemByUri.mockResolvedValue(song);
    await expect(
      executeCompanionPlayPlaylist(song.uri, DEADLINE),
    ).rejects.toThrow("is not a playlist");
    expect(apiMock.playMedia).not.toHaveBeenCalled();
  });

  it("requires an available selected player", async () => {
    storeMock.activePlayer = { player_id: PLAYER_ID, available: false };
    await expect(
      executeCompanionPlayPlaylist("Morning", DEADLINE),
    ).rejects.toThrow("Selected player is not available");
    storeMock.activePlayer = undefined;
    await expect(
      executeCompanionPlayPlaylist("Morning", DEADLINE),
    ).rejects.toThrow("No selected player");
    expect(apiMock.getLibraryPlaylists).not.toHaveBeenCalled();
  });

  it("reports the outcome to the companion app and clears the bridge on disconnect", async () => {
    apiMock.getLibraryPlaylists.mockResolvedValue([morning]);
    await initializeCompanionIntegration("");
    await window.__COMPANION_PLAY_PLAYLIST__!("request-1", "Morning", DEADLINE);
    expect(invoke).toHaveBeenCalledWith("complete_applescript_playlist", {
      requestId: "request-1",
      error: null,
    });
    apiMock.playMedia.mockRejectedValueOnce(new Error("server rejected"));
    await window.__COMPANION_PLAY_PLAYLIST__!("request-2", "Morning", DEADLINE);
    expect(invoke).toHaveBeenCalledWith("complete_applescript_playlist", {
      requestId: "request-2",
      error: "server rejected",
    });
    cleanupCompanionIntegration();
    expect(window.__COMPANION_PLAY_PLAYLIST__).toBeUndefined();
  });
});

describe("companion now-playing position", () => {
  it("reports the position extrapolated to now, not the last one the server sent", async () => {
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 10,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({ playback_state: PlaybackState.PLAYING });

    vi.setSystemTime((NOW + 4) * 1000);
    await initializeAndSettle();

    expect(lastNowPlaying().elapsed).toBe(14);
  });

  it("scales the position by the playback speed of the current item", async () => {
    // an audiobook or podcast played at 1.5x drifts without this
    seedQueue({
      queue_id: "q1",
      state: PlaybackState.PLAYING,
      active: true,
      current_item: { extra_attributes: { playback_speed: 1.5 } },
    });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 100,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({ playback_state: PlaybackState.PLAYING });

    vi.setSystemTime((NOW + 10) * 1000);
    await initializeAndSettle();

    expect(lastNowPlaying().elapsed).toBe(115); // 100 + 10 * 1.5
  });

  it("prefers current_media timing over the legacy player-level fields", async () => {
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: {
        title: "Track",
        elapsed_time: 20,
        elapsed_time_last_updated: NOW,
      },
      elapsed_time: 999,
      elapsed_time_last_updated: NOW,
    });

    vi.setSystemTime((NOW + 3) * 1000);
    await initializeAndSettle();

    expect(lastNowPlaying().elapsed).toBe(23);
  });

  it("falls back to the player-level position when current_media reports none", async () => {
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { title: "Track" },
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
    });

    vi.setSystemTime((NOW + 6) * 1000);
    await initializeAndSettle();

    expect(lastNowPlaying().elapsed).toBe(36);
  });

  it("holds the position while paused", async () => {
    seedQueue({ queue_id: "q1", state: PlaybackState.PAUSED, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 42,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({ playback_state: PlaybackState.PAUSED });

    vi.setSystemTime((NOW + 50) * 1000);
    await initializeAndSettle();

    const nowPlaying = lastNowPlaying();
    expect(nowPlaying.elapsed).toBe(42);
    expect(nowPlaying.is_playing).toBe(false);
  });

  it("reports no position when no timing source is available", async () => {
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { title: "Track" },
    });

    await initializeAndSettle();

    expect(lastNowPlaying().elapsed).toBeNull();
  });

  it("ignores the position of players the payload is not about", async () => {
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 10,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({ playback_state: PlaybackState.PLAYING });
    // another player, playing something else at its own speed
    apiMock.players["p2"] = { player_id: "p2", active_source: "q2" };
    apiMock.queues["q2"] = {
      queue_id: "q2",
      state: PlaybackState.PLAYING,
      active: true,
      current_item: { extra_attributes: { playback_speed: 2 } },
    };
    apiMock.queueElapsedTime["q2"] = {
      elapsed_time: 500,
      elapsed_time_last_updated: NOW,
    };

    vi.setSystemTime((NOW + 4) * 1000);
    await initializeAndSettle();

    const nowPlaying = lastNowPlaying();
    expect(nowPlaying.player_id).toBe(PLAYER_ID);
    expect(nowPlaying.elapsed).toBe(14);
  });

  it("pushes the position as of each push, so a later push carries a fresh one", async () => {
    // The companion only consumes this for Discord Rich Presence, which turns it
    // into an absolute start timestamp and runs its own progress bar from there,
    // so an accurate value per push is enough and no periodic tick is needed.
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 0,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "track://1", title: "First" },
    });

    await initializeAndSettle();
    expect(lastNowPlaying().elapsed).toBe(0);

    // a track change 30s later re-pushes, with the position as of the push
    vi.setSystemTime((NOW + 30) * 1000);
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 5,
      elapsed_time_last_updated: NOW + 28,
    };
    seedPlayer({ current_media: { uri: "track://2", title: "Second" } });
    await nextTick();
    await settlePush();

    const nowPlaying = lastNowPlaying();
    expect(nowPlaying.track).toBe("Second");
    expect(nowPlaying.elapsed).toBe(7); // 5 + (30 - 28)
  });

  it("re-pushes after a seek, so Discord stops running from the old position", async () => {
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 10,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "track://1", title: "First", duration: 300 },
    });

    await initializeAndSettle();
    const pushCount = nowPlayingPushes().length;

    // 5s later the user seeks to 2:00, which changes neither track nor state
    vi.setSystemTime((NOW + 5) * 1000);
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 120,
      elapsed_time_last_updated: NOW + 5,
    };
    await nextTick();
    await settlePush();

    expect(nowPlayingPushes()).toHaveLength(pushCount + 1);
    expect(lastNowPlaying().elapsed).toBe(120);
  });

  it("pushes a seek once, not again for the player update that follows it", async () => {
    // The server re-bases the queue timing and then triggers a player update
    // carrying the same fresh position; Discord must not be told twice.
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 10,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "track://1", title: "First", duration: 300 },
    });

    await initializeAndSettle();
    const pushCount = nowPlayingPushes().length;

    vi.setSystemTime((NOW + 5) * 1000);
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 120,
      elapsed_time_last_updated: NOW + 5,
    };
    await nextTick();
    seedPlayer({
      current_media: {
        uri: "track://1",
        title: "First",
        duration: 300,
        elapsed_time: 120,
        elapsed_time_last_updated: NOW + 5,
      },
    });
    await nextTick();
    await settlePush();

    expect(nowPlayingPushes()).toHaveLength(pushCount + 1);
  });

  it("drops a pending push on cleanup instead of reviving the cleared state", async () => {
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 10,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "track://1", title: "First", duration: 300 },
    });

    await initializeAndSettle();

    // seek, then disconnect before the push it scheduled comes due
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 120,
      elapsed_time_last_updated: NOW,
    };
    await nextTick();
    cleanupCompanionIntegration();
    await settlePush();

    expect(lastNowPlaying().track).toBeNull();
  });

  it("keeps pushing during a run of changes instead of holding off", async () => {
    // Dragging a seek slider reports a new position over and over; each push
    // waits for the rest of a change, but a next change must not defer it again.
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 0,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "track://1", title: "First", duration: 600 },
    });

    await initializeAndSettle();
    const pushCount = nowPlayingPushes().length;

    for (let step = 1; step <= 5; step++) {
      apiMock.queueElapsedTime["q1"] = {
        elapsed_time: step * 30,
        elapsed_time_last_updated: NOW,
      };
      await nextTick();
      await vi.advanceTimersByTimeAsync(100);
    }
    await settlePush();

    expect(nowPlayingPushes().length).toBeGreaterThan(pushCount);
    // the position last dragged to, not one of the four before it
    expect(lastNowPlaying().elapsed).toBeGreaterThanOrEqual(150);
    expect(lastNowPlaying().elapsed).toBeLessThan(155);
  });

  it("re-pushes after a reconnect rather than reusing the old watcher", async () => {
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 10,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "track://1", title: "First", duration: 300 },
    });

    await initializeAndSettle();

    // a seek arms a push, then the connection is re-established before it runs
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 120,
      elapsed_time_last_updated: NOW,
    };
    await nextTick();
    await initializeCompanionIntegration("");
    const pushCount = nowPlayingPushes().length;
    await settlePush();

    // the fresh watcher pushes once; the abandoned one does not push at all
    expect(nowPlayingPushes()).toHaveLength(pushCount + 1);
    // and it carries the seeked-to position, not the one it started from
    expect(lastNowPlaying().elapsed).toBeGreaterThanOrEqual(120);
    expect(lastNowPlaying().elapsed).toBeLessThan(125);
  });

  it("does not push while the timing source only re-bases on itself", async () => {
    // Discord rate-limits activity updates to roughly one per 15s, so a timing
    // source that re-anchors as it goes must not turn each re-anchor into a push.
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 0,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "track://1", title: "First", duration: 300 },
    });

    await initializeAndSettle();
    const pushCount = nowPlayingPushes().length;

    for (let second = 1; second <= 30; second++) {
      vi.setSystemTime((NOW + second) * 1000);
      // the reported position lags the update a little, as a real one does
      apiMock.queueElapsedTime["q1"] = {
        elapsed_time: second - 0.4,
        elapsed_time_last_updated: NOW + second,
      };
      await nextTick();
    }
    // let any push these wrongly scheduled come due, so it is not missed here
    await settlePush();

    expect(nowPlayingPushes()).toHaveLength(pushCount);
  });

  it.each([
    ["the player update first", ["player", "queue"]],
    ["the queue update first", ["queue", "player"]],
  ] as const)(
    "pushes a track change once and with the new track's position, %s",
    async (_name, order) => {
      // The new media and the re-based queue timing arrive as separate events,
      // so either one alone describes half of the old track and half of the new.
      seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
      apiMock.queueElapsedTime["q1"] = {
        elapsed_time: 240,
        elapsed_time_last_updated: NOW,
      };
      seedPlayer({
        playback_state: PlaybackState.PLAYING,
        current_media: { uri: "track://1", title: "First", duration: 240 },
      });

      await initializeAndSettle();
      const pushCount = nowPlayingPushes().length;

      vi.setSystemTime((NOW + 1) * 1000);
      const events = {
        player: () =>
          seedPlayer({
            current_media: { uri: "track://2", title: "Second", duration: 200 },
          }),
        queue: () => {
          apiMock.queueElapsedTime["q1"] = {
            elapsed_time: 0,
            elapsed_time_last_updated: NOW + 1,
          };
        },
      };
      for (const event of order) {
        events[event]();
        await nextTick();
      }
      await settlePush();

      const nowPlaying = lastNowPlaying();
      expect(nowPlayingPushes()).toHaveLength(pushCount + 1);
      expect(nowPlaying.track).toBe("Second");
      expect(nowPlaying.elapsed).toBe(0);
    },
  );

  it("re-pushes when the playback speed changes", async () => {
    // The position stays put but Discord's implied end timestamp moves.
    seedQueue({
      queue_id: "q1",
      state: PlaybackState.PLAYING,
      active: true,
      current_item: { extra_attributes: { playback_speed: 1 } },
    });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 60,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "book://1", title: "Chapter 1", duration: 3600 },
    });

    await initializeAndSettle();
    const pushCount = nowPlayingPushes().length;

    apiMock.queues["q1"].current_item = {
      extra_attributes: { playback_speed: 1.5 },
    };
    await nextTick();
    await settlePush();

    expect(nowPlayingPushes()).toHaveLength(pushCount + 1);
  });

  it("does not push on its own while a track plays on", async () => {
    // Guards the no-tick decision above: pushes follow track and state changes,
    // not the clock, so nothing keeps re-sending a position Discord already has.
    seedQueue({ queue_id: "q1", state: PlaybackState.PLAYING, active: true });
    apiMock.queueElapsedTime["q1"] = {
      elapsed_time: 0,
      elapsed_time_last_updated: NOW,
    };
    seedPlayer({
      playback_state: PlaybackState.PLAYING,
      current_media: { uri: "track://1", title: "First" },
    });

    await initializeAndSettle();
    const pushCount = nowPlayingPushes().length;

    // the position advances and any interval would come due
    vi.setSystemTime((NOW + 60) * 1000);
    await vi.advanceTimersByTimeAsync(60_000);
    await nextTick();

    expect(nowPlayingPushes()).toHaveLength(pushCount);
  });
});
