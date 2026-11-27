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
    calibration: null,
    recordings_kept: false,
    checks: { quiet: null, quiet_live: null, level: null, self_test: null },
    issues: [],
    spots: [{ index: 0, status: "ok", issues: [] }],
    sweep: null,
    live_level: null,
    result: null,
    profile_id: null,
    preview: null,
    preview_switching: false,
    started_at: 0,
    progress: null,
    error: null,
    ...overrides,
  };
}

/**
 * A complete result that offers every version, with the recommended one selected.
 */
export function roomCorrectionResult(
  overrides: Partial<RoomCorrectionResult> = {},
): RoomCorrectionResult {
  return {
    variants: {
      off: { not_allowed: null },
      parametric: { not_allowed: null },
      detailed: { not_allowed: null },
      bass_timing: { not_allowed: null },
      full_timing: { not_allowed: null },
    },
    summary: { corrected_range_hz: [40, 8000], unchanged_ranges_hz: [] },
    about_room: {
      freq_hz: [100, 1000],
      channels: { FL: { before_db: [6, 0], after_db: [0, 0] } },
    },
    quieter_db: { off: 0, parametric: 3 },
    recommended: "parametric",
    selected: "parametric",
    design: {
      sound: { preset: "neutral", bass_db: 0, treble_db: 0 },
      options: {
        full_range: false,
        strong_correction: false,
        ignore_mic_limits: false,
        ringing_correction: true,
        dip_lift: false,
        pair_cancel: false,
        respect_speaker_bass: true,
      },
    },
    available_options: ["strong_correction", "ignore_mic_limits"],
    default_options: {
      full_range: false,
      strong_correction: false,
      ignore_mic_limits: false,
      ringing_correction: true,
      dip_lift: false,
      pair_cancel: false,
      respect_speaker_bass: true,
    },
    quick: false,
    follows_speaker: false,
    timing: null,
    ringing: [],
    centering: null,
    reflections: [],
    speaker_bass: false,
    early_sound: {},
    ...overrides,
  };
}
