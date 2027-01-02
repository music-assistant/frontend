/**
 * Companion App Integration
 *
 * This module provides integration with Music Assistant Companion apps
 * (desktop, mobile, etc.). When running in a companion app, it enables
 * native features like:
 * - Discord Rich Presence (shows currently playing track)
 * - System tray with now-playing info
 * - Native Sendspin audio player (companion app handles audio playback)
 * - Future: Native notifications, media keys, etc.
 *
 * Detection: The companion app exposes a global object with an `invoke` function:
 * - Tauri apps: window.__TAURI__ (automatically set by Tauri)
 * - Other frameworks: window.__COMPANION__ (custom, must provide invoke function)
 *
 * The invoke function signature: invoke<T>(cmd: string, args?: object) => Promise<T>
 *
 * When not running in a companion app (e.g., in a browser), all functions are no-ops.
 */

import {
  ActiveTiming,
  resolveActiveElapsedTime,
  resolveActiveTiming,
  toElapsedTime,
} from "@/helpers/activeElapsedTime";
import type { ExternalLoginAnswer } from "@/helpers/external_login";
import {
  groupSupportsVolume,
  isPlayerGrouped,
} from "@/helpers/player_grouping";
import { findPlaylistsByName } from "@/helpers/playlist_name";
import { getMediaImageUrl, isWebUrl } from "@/helpers/utils";
import { api } from "@/plugins/api";
import {
  MediaType,
  PlaybackState,
  Player,
  PlayerFeature,
  PlayerSource,
  Playlist,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";
import { promiseTimeout } from "@vueuse/core";
import { ref, watch } from "vue";

declare global {
  interface Window {
    __TAURI__?: {
      core?: { invoke: CompanionInvoke };
      invoke?: CompanionInvoke;
    };
    __COMPANION__?: {
      invoke?: CompanionInvoke;
    };
    __COMPANION_PLAYER_COMMAND__?: (command: string) => Promise<void>;
    __COMPANION_VOLUME_COMMAND__?: (
      requestId: string,
      operation: "get" | "set" | "up" | "down",
      value?: number,
    ) => Promise<void>;
    __COMPANION_PLAY_PLAYLIST__?: (
      requestId: string,
      playlist: string,
      deadline: number,
    ) => Promise<void>;
  }
}

/**
 * Check if running in a companion app
 * Detects either Tauri context (__TAURI__) or custom companion context (__COMPANION__)
 */
export const isCompanionApp = (): boolean => {
  if (typeof window === "undefined") return false;

  // Tauri companion app
  if ("__TAURI__" in window) return true;

  // Other companion app frameworks (e.g., Electron, React Native, etc.)
  if ("__COMPANION__" in window) return true;

  return false;
};

/**
 * Whether the app is running in companion mode (native desktop/mobile app)
 * When true, the frontend should NOT start its built-in Sendspin player
 * and may enable other companion-specific behaviors
 */
export const companionMode = ref(isCompanionApp());
export const hasCompanionSettings = ref(false);

interface CompanionCapabilities {
  hasSettingsScreen?: boolean;
}

export async function openCompanionSettings(): Promise<void> {
  const invoke = getCompanionInvoke();
  if (!invoke || !hasCompanionSettings.value) {
    throw new Error("Companion settings are unavailable");
  }
  await invoke("open_companion_settings");
}

// Type for the invoke function
type CompanionInvoke = <T>(
  cmd: string,
  args?: Record<string, unknown>,
) => Promise<T>;

/**
 * Get the invoke function from the companion app context
 * Returns null if not running in a companion app
 */
const getCompanionInvoke = (): CompanionInvoke | null => {
  if (typeof window === "undefined") return null;

  // Tauri companion app
  if (window.__TAURI__) {
    const tauri = window.__TAURI__;
    return tauri?.core?.invoke || tauri?.invoke || null;
  }

  // Other companion app frameworks
  if (window.__COMPANION__) {
    const companion = window.__COMPANION__;
    return companion?.invoke || null;
  }

  return null;
};
/**
 * Now-playing information for the desktop app
 */
export interface NowPlaying {
  /** Whether something is currently playing */
  is_playing: boolean;
  /** Track name */
  track: string | null;
  /** Artist name */
  artist: string | null;
  /** Album name */
  album: string | null;
  /** Image URL */
  image_url: string | null;
  /** Player name */
  player_name: string | null;
  /** Player ID */
  player_id: string | null;
  /** Duration in seconds */
  duration: number | null;
  /** Elapsed time in seconds */
  elapsed: number | null;
  /** Whether play action is available */
  can_play: boolean;
  /** Whether pause action is available */
  can_pause: boolean;
  /** Whether next track action is available */
  can_next: boolean;
  /** Whether previous track action is available */
  can_previous: boolean;
}

/**
 * Get the companion app version
 */
export const getCompanionAppVersion = async (): Promise<string | null> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return null;

  try {
    return await invoke<string>("get_app_version");
  } catch {
    return null;
  }
};

/**
 * Get the companion app's Sendspin player ID
 * This can be used to show a "This Device" badge in the player list
 */
export const getCompanionPlayerId = async (): Promise<string | null> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return null;

  try {
    return await invoke<string | null>("get_sendspin_player_id");
  } catch {
    return null;
  }
};

// An input of the computer, as the desktop app lists it.
export interface AudioInput {
  id: string;
  name: string;
  isDefault: boolean;
  channels: number;
}

const LIST_INPUTS_COMMAND = "list_audio_inputs";

/**
 * List the computer's audio inputs for room correction, null where this client
 * cannot record. Rejects when the desktop app could not list them.
 */
export const listCompanionAudioInputs = async (): Promise<
  AudioInput[] | null
> => {
  const invoke = getCompanionInvoke();
  if (!invoke || api.isRemoteConnection.value) return null;

  try {
    return await invoke<AudioInput[]>(LIST_INPUTS_COMMAND);
  } catch (err) {
    // older companion app versions do not have this command, and refuse it by its name
    if (String(err).includes(LIST_INPUTS_COMMAND)) return null;
    throw err;
  }
};

/** Record a room correction session through an input of the computer, once the server accepted it. */
export const startCompanionCapture = async (
  sessionId: string,
  deviceId: string,
  channel: number,
): Promise<void> => {
  const invoke = getCompanionInvoke();
  if (!invoke) throw new Error("Not running in the desktop app");
  await invoke("start_room_correction_capture", {
    sessionId,
    deviceId,
    channel,
  });
};

export const stopCompanionCapture = async (
  sessionId: string,
): Promise<void> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return;
  await invoke("stop_room_correction_capture", { sessionId });
};

// The app only has to open a port on the computer itself.
const SIGN_IN_LISTENER_TIMEOUT_MS = 3000;

/**
 * Have the desktop app receive a sign-in that runs in the system browser.
 *
 * @returns The address the sign-in has to return to, or null when this client
 *   can't receive it, as a browser or an older desktop app
 */
export const startCompanionSignInListener = async (): Promise<
  string | null
> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return null;

  try {
    const returnUrl = await Promise.race([
      invoke<string>("start_sign_in_listener"),
      promiseTimeout(SIGN_IN_LISTENER_TIMEOUT_MS),
    ]);
    return typeof returnUrl === "string" && isWebUrl(returnUrl)
      ? returnUrl
      : null;
  } catch {
    // older companion app versions do not have this command
    return null;
  }
};

/** Open the page of a sign-in in the system browser. */
export const openCompanionSignIn = async (url: string): Promise<void> => {
  const invoke = getCompanionInvoke();
  if (!invoke) throw new Error("Not running in the desktop app");
  await invoke("open_sign_in_page", { url });
};

/**
 * Wait for the system browser to return from a sign-in
 *
 * @param returnUrl - The address startCompanionSignInListener gave
 * @returns What it returned with, or null once the app stopped listening
 */
export const waitForCompanionSignIn = async (
  returnUrl: string,
): Promise<ExternalLoginAnswer | null> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return null;

  try {
    return await invoke<ExternalLoginAnswer | null>("wait_for_sign_in_return", {
      returnUrl,
    });
  } catch (error) {
    console.warn("[Companion] Failed to wait for the sign-in:", error);
    return null;
  }
};

/** Have the desktop app stop listening on an address for a sign-in. */
export const stopCompanionSignInListener = async (
  returnUrl: string,
): Promise<void> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return;

  try {
    await invoke("stop_sign_in_listener", { returnUrl });
  } catch (error) {
    // the app stops by itself after a while
    console.warn("[Companion] Failed to stop the sign-in listener:", error);
  }
};

/**
 * Configure the companion app's Sendspin client with the MA server URL
 * This allows the native player to connect to Sendspin
 *
 * @param serverBaseUrl - The base URL of the MA server (e.g., "http://192.168.1.100:8095")
 * @param authToken - Auth token for the MA server proxy (required)
 * @returns The player ID if the client was started, null otherwise
 */
export const configureSendspin = async (
  serverBaseUrl: string,
  authToken: string,
): Promise<string | null> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return null;

  try {
    console.log(
      "[Companion] Configuring Sendspin with server URL:",
      serverBaseUrl,
    );
    const playerId = await invoke<string | null>("configure_sendspin", {
      serverBaseUrl,
      authToken,
    });
    if (playerId) {
      console.log("[Companion] Sendspin client started with ID:", playerId);
    }
    return playerId;
  } catch (error) {
    console.warn("[Companion] Failed to configure Sendspin:", error);
    return null;
  }
};

/**
 * Update the now-playing information in the desktop app
 * This updates the system tray tooltip and Discord Rich Presence
 */
const updateNowPlaying = async (nowPlaying: NowPlaying): Promise<void> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return;

  try {
    await invoke("update_now_playing", { nowPlaying });
  } catch (error) {
    console.warn("[Companion] Failed to update now-playing:", error);
  }
};

/**
 * Get the active source from a player (for capabilities)
 */
const getActiveSource = (player: Player): PlayerSource | undefined => {
  if (!player.active_source || !player.source_list) return undefined;
  return player.source_list.find(
    (source) => source.id === player.active_source,
  );
};

/**
 * Extract now-playing info from the active player
 */
const extractNowPlaying = (player: Player | undefined): NowPlaying => {
  if (!player) {
    return {
      is_playing: false,
      track: null,
      artist: null,
      album: null,
      image_url: null,
      player_name: null,
      player_id: null,
      duration: null,
      elapsed: null,
      can_play: false,
      can_pause: false,
      can_next: false,
      can_previous: false,
    };
  }

  const media = player.current_media;
  const activeSource = getActiveSource(player);
  const isPlaying = player.playback_state === PlaybackState.PLAYING;

  // Get capabilities from active source
  const canPlayPause = activeSource?.can_play_pause ?? !!media;
  const canNextPrev = activeSource?.can_next_previous ?? false;

  // Get album art URL (convert to full URL if needed)
  let imageUrl: string | null = null;
  if (media?.image_url) {
    imageUrl = getMediaImageUrl(media.image_url);
  }

  // Discord Rich Presence turns this into an absolute start timestamp and runs
  // its own progress bar from there, so it needs the position as of now rather
  // than as of the last server update.
  const elapsed = resolveActiveElapsedTime(player.player_id);

  return {
    is_playing: isPlaying,
    track: media?.title || null,
    artist: media?.artist || null,
    album: media?.album || null,
    image_url: imageUrl,
    player_name: player.name,
    player_id: player.player_id,
    duration: media?.duration || null,
    elapsed: elapsed === undefined ? null : Math.round(elapsed),
    // Play is available when not playing, pause when playing (if source supports it)
    can_play: !isPlaying && canPlayPause,
    can_pause: isPlaying && canPlayPause,
    can_next: canNextPrev,
    can_previous: canNextPrev,
  };
};

// Store the unwatch function for cleanup
let unwatchNowPlaying: (() => void) | null = null;
// Drops a push that is still waiting for the rest of a change to arrive
let cancelPendingPush: (() => void) | null = null;

/**
 * Handle player commands from the companion app (tray controls)
 * This is called via window.__COMPANION_PLAYER_COMMAND__ from Rust
 */
const handlePlayerCommand = async (command: string): Promise<void> => {
  console.log("[Companion] Received player command:", command);

  const player = store.activePlayer;
  if (!player) {
    console.warn("[Companion] No active player to control");
    return;
  }

  try {
    switch (command) {
      case "play":
        await api.playerCommandPlay(player.player_id);
        break;
      case "pause":
        await api.playerCommandPause(player.player_id);
        break;
      case "next":
        await api.playerCommandNext(player.player_id);
        break;
      case "previous":
        await api.playerCommandPrevious(player.player_id);
        break;
      case "stop":
        await api.playerCommandStop(player.player_id);
        break;
      default:
        console.warn("[Companion] Unknown player command:", command);
    }
  } catch (error) {
    console.error("[Companion] Failed to execute player command:", error);
  }
};

export type CompanionVolumeOperation = "get" | "set" | "up" | "down";

/** Execute a volume request against the player selected when this call begins. */
export const executeCompanionVolume = async (
  operation: CompanionVolumeOperation,
  value?: number,
): Promise<number | null> => {
  const player = store.activePlayer;
  if (!player) throw new Error("No selected player");
  const grouped = isPlayerGrouped(player);
  if (
    !player.available ||
    player.powered === false ||
    !(grouped
      ? groupSupportsVolume(player, api.players)
      : player.supported_features.includes(PlayerFeature.VOLUME_SET))
  ) {
    throw new Error("Selected player does not support volume control");
  }
  const playerId = player.player_id;
  if (operation === "set") {
    if (!Number.isInteger(value) || value! < 0 || value! > 100)
      throw new Error("Volume must be an integer from 0 to 100");
    if (grouped) {
      await api.playerCommandGroupVolume(playerId, value!);
    } else {
      await api.playerCommandVolumeSet(playerId, value!);
    }
    return null;
  }
  if (value !== undefined) throw new Error("Unexpected volume value");
  if (operation === "up") {
    if (grouped) {
      await api.playerCommandGroupVolumeUp(playerId);
    } else {
      await api.playerCommandVolumeUp(playerId);
    }
    return null;
  }
  if (operation === "down") {
    if (grouped) {
      await api.playerCommandGroupVolumeDown(playerId);
    } else {
      await api.playerCommandVolumeDown(playerId);
    }
    return null;
  }
  if (operation !== "get") throw new Error("Unknown volume operation");
  const current = await api.getPlayer(playerId);
  const volume = current
    ? isPlayerGrouped(current)
      ? current.group_volume
      : current.volume_level
    : undefined;
  if (!Number.isInteger(volume) || volume == null || volume < 0 || volume > 100)
    throw new Error("Selected player has no available volume");
  return volume;
};

const handleCompanionVolume = async (
  requestId: string,
  operation: CompanionVolumeOperation,
  value?: number,
): Promise<void> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return;
  let volume: number | null = null;
  let error: string | null = null;
  try {
    volume = await executeCompanionVolume(operation, value);
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Volume command failed";
  }
  await invoke("complete_applescript_volume", { requestId, volume, error });
};

const PLAYLIST_PAGE_SIZE = 500;
// provider://playlist/id, a share link, or Spotify's own spotify:playlist:id
const URI_PATTERN = /:\/\/|^spotify:playlist:/;

const getAllLibraryPlaylists = async (): Promise<Playlist[]> => {
  const all: Playlist[] = [];
  let page: Playlist[];
  do {
    page = await api.getLibraryPlaylists(
      undefined,
      undefined,
      PLAYLIST_PAGE_SIZE,
      all.length,
    );
    all.push(...page);
  } while (page.length === PLAYLIST_PAGE_SIZE);
  return all;
};

/** Resolve a playlist URI or the exact name of a library playlist to a URI. */
const resolvePlaylistUri = async (playlist: string): Promise<string> => {
  if (URI_PATTERN.test(playlist)) {
    const item = await api.getItemByUri(playlist);
    if (item.media_type !== MediaType.PLAYLIST)
      throw new Error(`"${playlist}" is not a playlist`);
    return item.uri;
  }
  // The server's search only finds a translated name when nothing else matches,
  // so compare against the names as they are listed instead.
  const matches = findPlaylistsByName(await getAllLibraryPlaylists(), playlist);
  if (matches.length === 0)
    throw new Error(`Playlist "${playlist}" not found in the library`);
  if (matches.length > 1) {
    const uris = matches.map((match) => match.uri).join(", ");
    throw new Error(
      `More than one playlist is named "${playlist}", use a URI instead: ${uris}`,
    );
  }
  return matches[0].uri;
};

/**
 * Play a playlist on the player selected when this call begins.
 *
 * From `deadline` on (ms since the epoch) the companion app has reported a failure,
 * so playback must no longer start: it could replace what the user has chosen since.
 */
export const executeCompanionPlayPlaylist = async (
  playlist: string,
  deadline: number,
): Promise<void> => {
  const player = store.activePlayer;
  if (!player) throw new Error("No selected player");
  if (!player.available) throw new Error("Selected player is not available");
  const playerId = player.player_id;
  const uri = await resolvePlaylistUri(playlist);
  if (Date.now() >= deadline)
    throw new Error("Finding the playlist took too long");
  await api.playMedia(uri, undefined, { queue_id: playerId });
};

const handleCompanionPlayPlaylist = async (
  requestId: string,
  playlist: string,
  deadline: number,
): Promise<void> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return;
  let error: string | null = null;
  try {
    await executeCompanionPlayPlaylist(playlist, deadline);
  } catch (cause) {
    error = cause instanceof Error ? cause.message : "Playing playlist failed";
  }
  await invoke("complete_applescript_playlist", { requestId, error });
};

/**
 * Register the global player command handler
 */
const registerPlayerCommandHandler = (): void => {
  if (typeof window === "undefined") return;

  // Expose the handler as a global function that Rust can call via eval
  window.__COMPANION_PLAYER_COMMAND__ = handlePlayerCommand;
  window.__COMPANION_VOLUME_COMMAND__ = handleCompanionVolume;
  window.__COMPANION_PLAY_PLAYLIST__ = handleCompanionPlayPlaylist;
  console.log("[Companion] Registered player command handler");
};

/**
 * Unregister the global player command handler
 */
const unregisterPlayerCommandHandler = (): void => {
  if (typeof window === "undefined") return;

  delete window.__COMPANION_PLAYER_COMMAND__;
  delete window.__COMPANION_VOLUME_COMMAND__;
  delete window.__COMPANION_PLAY_PLAYLIST__;
};

/**
 * Everything about the active player that decides whether the companion app
 * needs a fresh now-playing push.
 *
 * `timing` is a snapshot, carrying the playback state of the source it came from,
 * so it stays usable as the baseline a later position is compared against.
 */
interface NowPlayingSignal {
  uri?: string;
  title?: string | null;
  artist?: string | null;
  state?: PlaybackState;
  playerId?: string;
  timing?: ActiveTiming;
}

// How far the position may drift from the projection of the last push before it
// counts as a jump rather than normal progression. Smaller offsets are not worth
// an update: Discord's bar is only accurate to the second anyway. The comparison
// cancels out the current time, so neither clock drift nor a refreshed server
// time estimate can register as a jump.
const POSITION_JUMP_SECONDS = 2;

// How long to let the rest of a change arrive before pushing it. One change
// reaches the frontend as several messages - the queue's timing and the player's
// media are separate events - so pushing on the first would send the new track
// with the old position, and Discord may rate-limit the correction away. Kept
// short because the messages arrive in one burst, and because the tray and the
// OS media controls consume the same push and should not visibly lag.
const PUSH_COALESCE_MS = 250;

/**
 * Whether the companion app has to be told about this signal, given the one the
 * last push was based on.
 *
 * Discord Rich Presence turns a push into absolute start/end timestamps and runs
 * its own progress bar from them, so it needs one whenever the track, the state
 * or the position moves off that projection - and none while the position merely
 * advances, because Discord rate-limits activity updates.
 */
const needsNowPlayingPush = (
  signal: NowPlayingSignal,
  pushed: NowPlayingSignal,
): boolean => {
  if (
    signal.uri !== pushed.uri ||
    signal.title !== pushed.title ||
    signal.artist !== pushed.artist ||
    signal.state !== pushed.state ||
    signal.playerId !== pushed.playerId
  ) {
    return true;
  }

  // A speed change leaves the position where it is but moves the end timestamp.
  if (signal.timing?.playbackSpeed !== pushed.timing?.playbackSpeed)
    return true;

  const projected = toElapsedTime(pushed.timing);
  const current = toElapsedTime(signal.timing);
  if (projected === undefined || current === undefined) {
    return projected !== current;
  }

  return Math.abs(current - projected) > POSITION_JUMP_SECONDS;
};

/**
 * Start watching the active player and push updates to Tauri
 */
const startNowPlayingWatcher = (): void => {
  // Don't start if already watching
  if (unwatchNowPlaying) {
    console.log("[Companion] Now-playing watcher already active, skipping");
    return;
  }

  console.log("[Companion] Starting now-playing watcher...");
  const invoke = getCompanionInvoke();
  if (!invoke) {
    console.warn("[Companion] No invoke function available");
    return;
  }

  // First, start the companion services (Discord RPC, etc.)
  invoke("start_desktop_services").catch((e) =>
    console.warn("[Companion] Failed to start services:", e),
  );

  // The signal the last push was based on, which every later one is judged
  // against, and the most recent one seen, which the next push is built from.
  let pushedSignal: NowPlayingSignal | undefined;
  let latestSignal: NowPlayingSignal | undefined;
  let pushTimer: ReturnType<typeof setTimeout> | undefined;

  const push = (): void => {
    pushTimer = undefined;
    pushedSignal = latestSignal;
    const nowPlaying = extractNowPlaying(store.activePlayer);
    updateNowPlaying(nowPlaying);
  };

  cancelPendingPush = (): void => {
    clearTimeout(pushTimer);
    pushTimer = undefined;
  };

  // Watch for changes in track, playback state or position
  unwatchNowPlaying = watch(
    (): NowPlayingSignal => ({
      uri: store.activePlayer?.current_media?.uri,
      title: store.activePlayer?.current_media?.title,
      artist: store.activePlayer?.current_media?.artist,
      state: store.activePlayer?.playback_state,
      playerId: store.activePlayer?.player_id,
      timing: resolveActiveTiming(store.activePlayer?.player_id),
    }),
    (signal) => {
      latestSignal = signal;
      if (pushedSignal && !needsNowPlayingPush(signal, pushedSignal)) return;

      // Every push waits, including the first: at startup the player and its
      // timing arrive separately too. Already waiting means the push takes
      // whatever has arrived by the time it runs, so the timer is not restarted
      // - a steady stream of changes must not hold it off indefinitely.
      if (pushTimer === undefined) {
        pushTimer = setTimeout(push, PUSH_COALESCE_MS);
      }
    },
    { immediate: true },
  );
};

/**
 * Stop watching the active player queue
 */
const stopNowPlayingWatcher = (): void => {
  // A pending push would otherwise land after the cleared state and revive it
  if (cancelPendingPush) {
    cancelPendingPush();
    cancelPendingPush = null;
  }
  if (unwatchNowPlaying) {
    console.log("[Companion] Stopping existing now-playing watcher");
    unwatchNowPlaying();
    unwatchNowPlaying = null;
  }
};

/**
 * Initialize companion app integration
 * Call this once the app is connected and authenticated to the MA server
 *
 * @param serverAddress - The MA server base URL (e.g., "http://192.168.1.100:8095")
 */
export const initializeCompanionIntegration = async (
  serverAddress: string,
): Promise<void> => {
  if (!isCompanionApp()) {
    return;
  }

  hasCompanionSettings.value = false;
  // Clean up any existing state first (handles reconnection case)
  stopNowPlayingWatcher();
  unregisterPlayerCommandHandler();

  console.log(
    "[Companion] Companion app detected, initializing integrations...",
  );

  // Enable companion mode - this disables the frontend's built-in Sendspin player
  companionMode.value = true;
  console.log("[Companion] Companion mode enabled");

  // Configure native Sendspin player (backend will check if enabled)
  if (serverAddress) {
    const token = authManager.getToken();
    if (token) {
      const playerId = await configureSendspin(serverAddress, token);
      // Store companion player ID so UI can show "This device" badge
      if (playerId) {
        store.companionPlayerId = playerId;
      }
    }
  }

  // Start watching now-playing and pushing to Tauri
  startNowPlayingWatcher();

  // Register handler for player commands from tray
  registerPlayerCommandHandler();

  // Signal to companion app that we're ready
  // This prevents the "outdated server" warning
  const invoke = getCompanionInvoke();
  if (invoke) {
    try {
      const capabilities = await invoke<CompanionCapabilities | null>(
        "companion_ready",
      );
      hasCompanionSettings.value = capabilities?.hasSettingsScreen === true;
    } catch {
      // Ignore - older companion app versions may not have this command
    }
  }

  // Log app version for debugging
  const version = await getCompanionAppVersion();
  if (version) {
    console.log("[Companion] App version:", version);
  }
};

/**
 * Clean up companion app integration
 * Call this when disconnecting from the MA server
 */
export const cleanupCompanionIntegration = (): void => {
  if (!isCompanionApp()) {
    return;
  }

  stopNowPlayingWatcher();
  unregisterPlayerCommandHandler();
  companionMode.value = false;
  hasCompanionSettings.value = false;
  store.companionPlayerId = undefined;

  // Clear now-playing state
  updateNowPlaying({
    is_playing: false,
    track: null,
    artist: null,
    album: null,
    image_url: null,
    player_name: null,
    player_id: null,
    duration: null,
    elapsed: null,
    can_play: false,
    can_pause: false,
    can_next: false,
    can_previous: false,
  });
};

/**
 * Notify the companion app that the user has logged out
 * This navigates back to the server selection screen
 */
export const notifyCompanionLogout = async (): Promise<void> => {
  const invoke = getCompanionInvoke();
  if (!invoke) return;

  try {
    await invoke("navigate_to_launcher");
  } catch (error) {
    console.warn("[Companion] Failed to navigate to launcher:", error);
  }
};
