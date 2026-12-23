import type {
  RoomCorrectionResult,
  RoomCorrectionSession,
} from "@/composables/room-correction/types";
import { AudioChannel } from "@/plugins/api/interfaces";

/**
 * A complete session of a stereo player, waiting to measure its second spot.
 */
export function roomCorrectionSession(
  overrides: Partial<RoomCorrectionSession> = {},
): RoomCorrectionSession {
  return {
    session_id: "session-1",
    player_id: "player-1",
    mode: "seat",
    channels: [AudioChannel.FL, AudioChannel.FR],
    state: "spot_done",
    next_spot: 1,
    spots_recommended: 5,
    spots_max: 5,
    spot_hint: "left",
    phone_checked: true,
    can_measure: true,
    can_set_volume: true,
    can_start_level: true,
    can_skip: true,
    can_continue_anyway: false,
    can_finish: true,
    volume: 30,
    measurement_seconds_left: null,
    capture: null,
    checks: { quiet: null, quiet_live: null, level: null, self_test: null },
    issues: [],
    spots: [{ index: 0, status: "ok", issues: [] }],
    sweep: null,
    live_level: null,
    result: null,
    preview: null,
    preview_switching: false,
    started_at: 0,
    progress: null,
    error: null,
    ...overrides,
  };
}

/**
 * A complete result with the recommended version selected.
 */
export function roomCorrectionResult(
  overrides: Partial<RoomCorrectionResult> = {},
): RoomCorrectionResult {
  return {
    quieter_db: { off: 0, parametric: 3 },
    selected: "parametric",
    design: {
      sound: { preset: "neutral", bass_db: 0, treble_db: 0 },
    },
    quick: false,
    follows_speaker: false,
    ...overrides,
  };
}
