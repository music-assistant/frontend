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
    selected: "parametric",
    ...overrides,
  };
}
