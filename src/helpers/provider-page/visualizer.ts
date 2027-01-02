// The app's side of a provider page that draws what a player plays: the app
// keeps the connection and the clock, and hands the page each frame at the
// moment its audio is heard.
import { resolvePlayer } from "@/helpers/players";
import type { VisualizerBinaryFrame } from "@/helpers/visualizer/binaryFrames";
import type { TrackInfo } from "@/helpers/visualizer/trackInfo";
import { store } from "@/plugins/store";
import {
  type ColorPalette,
  VisualizerRelayClient,
  type VisualizerType,
} from "@/plugins/visualizer-relay";
import { watch } from "vue";

/** What a page wants to see. */
export interface PageVisualizerOptions {
  types: VisualizerType[];
  // the player to watch; without it the page follows the one selected in the app
  player?: string;
}

/** A frame as a page gets it. */
export type PageVisualizerFrame =
  // the player that is watched from here on, null without one
  | { type: "player"; player: string | null }
  | { type: "waveform"; samples: Uint8Array; sampleRate: number }
  | { type: "spectrum"; levels: Float32Array }
  | { type: "loudness"; level: number }
  | { type: "peak"; strength: number }
  | { type: "beat"; downbeat: boolean }
  | { type: "color"; colors: ColorPalette }
  // what is known of the whole track, and how many seconds into it the player
  // is when the page gets this
  | ({ type: "track"; position: number | null } & Omit<TrackInfo, "startUs">)
  // nothing plays (any more) on the player
  | { type: "stopped" };

/**
 * How long a connection may take to come (back), in milliseconds, before the
 * page is told that nothing plays. A single reconnect stays within it.
 */
export const CONNECT_GRACE = 5000;

/**
 * Watch what a player plays for a page, over a connection of its own. Returns
 * the function that stops it.
 *
 * @param options - What the page wants to see.
 * @param onFrame - Called with each frame when it is due, and with the buffers
 *   to transfer along with it. Never called while the tab is hidden.
 */
export const watchPageVisualizer = (
  { types, player }: PageVisualizerOptions,
  onFrame: (frame: PageVisualizerFrame, buffers: ArrayBuffer[]) => void,
): (() => void) => {
  let client: VisualizerRelayClient | undefined;
  // the watched player, while the page was not told yet
  let watched: string | null | undefined;
  // the sample rate of what plays, or null while nothing does
  let sampleRate: number | null = null;
  // a palette the page did not get yet
  let colors: ColorPalette | undefined;
  // what is known of the track, while the page did not get it yet
  let track: TrackInfo | undefined;
  // whether the page was told that nothing plays
  let stopped = false;
  // when the connection was opened, or lost while something played
  let waitingSince = 0;
  let animationFrame = 0;

  const wake = () => {
    animationFrame ||= requestAnimationFrame(tick);
  };

  // everything goes to the page from here, so nothing does while the tab is
  // hidden; the loop rests while nothing plays
  const tick = (now: number) => {
    animationFrame = 0;
    if (watched !== undefined) {
      onFrame({ type: "player", player: watched }, []);
      watched = undefined;
    }
    if (colors) {
      onFrame({ type: "color", colors }, []);
      colors = undefined;
    }
    if (track && client?.synchronized) {
      onFrame(...toTrackFrame(track, client));
      track = undefined;
    }
    if (client && sampleRate !== null) {
      stopped = false;
      for (const frame of client.dueFrames()) {
        onFrame(...toPageFrame(frame, sampleRate));
      }
      wake();
    } else if (
      client &&
      !client.synchronized &&
      now - waitingSince < CONNECT_GRACE
    ) {
      wake();
    } else if (!stopped) {
      stopped = true;
      onFrame({ type: "stopped" }, []);
    }
  };

  const connect = (playerId: string | undefined) => {
    client?.close();
    client = undefined;
    watched = playerId ?? null;
    sampleRate = null;
    colors = undefined;
    track = undefined;
    stopped = false;
    waitingSince = performance.now();
    if (playerId) {
      client = new VisualizerRelayClient(
        {
          onColor: (palette) => {
            colors = palette;
            wake();
          },
          onTrack: (info) => {
            track = info;
            wake();
          },
          onStream: (rate) => {
            if (sampleRate !== null) waitingSince = performance.now();
            sampleRate = rate;
            // the next timeline brings its own
            track = undefined;
            wake();
          },
        },
        playerId,
        types,
      );
      client.connect();
    }
    wake();
  };

  const stopFollowing = watch(
    () => (player ? resolvePlayer(player) : store.activePlayer)?.player_id,
    connect,
    { immediate: true },
  );

  return () => {
    stopFollowing();
    client?.close();
    cancelAnimationFrame(animationFrame);
  };
};

const toTrackFrame = (
  { startUs, ...known }: TrackInfo,
  client: VisualizerRelayClient,
): [PageVisualizerFrame, ArrayBuffer[]] => {
  const position = startUs === null ? null : client.secondsSince(startUs);
  const curves = [known.energy, known.bass, known.vocals];
  return [
    { type: "track", position, ...known },
    curves.flatMap((curve) => (curve ? [curve.buffer] : [])),
  ];
};

const toPageFrame = (
  frame: VisualizerBinaryFrame,
  sampleRate: number,
): [PageVisualizerFrame, ArrayBuffer[]] => {
  switch (frame.kind) {
    case "waveform": {
      // the received buffer starts with a header, which is not for the page
      const samples = frame.samples.slice();
      return [{ type: "waveform", samples, sampleRate }, [samples.buffer]];
    }
    case "spectrum": {
      const { levels } = frame;
      return [{ type: "spectrum", levels }, [levels.buffer]];
    }
    case "loudness":
      return [{ type: "loudness", level: frame.level }, []];
    case "peak":
      return [{ type: "peak", strength: frame.strength }, []];
    case "beat":
      return [{ type: "beat", downbeat: frame.isDownbeat }, []];
  }
};
