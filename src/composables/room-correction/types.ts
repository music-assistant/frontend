// The room correction models of the server (`music_assistant_models.room_correction`).
import type { AudioChannel } from "@/plugins/api/interfaces";

export type RoomCorrectionVariant =
  // no correction, played as loud as the selected version while comparing
  | "off"
  // parametric EQ bands, the recommended version
  | "parametric"
  // a detailed level correction as FIR taps
  | "detailed"
  // detailed, with the timing of the bass corrected too
  | "bass_timing"
  // detailed, with the timing of the whole range corrected too
  | "full_timing"
  // a version this client does not know
  | "unknown";

export type RoomCorrectionMode =
  // one seat, measured at spots around the listener's head
  | "seat"
  // the whole room, measured at the places people listen
  | "room"
  | "unknown";

// How a measurement is started.
export interface RoomCorrectionStartOptions {
  mode: RoomCorrectionMode;
  // measure the player as one speaker even when its output is stereo
  mono: boolean;
  keepRecordings: boolean;
}

export type RoomCorrectionState =
  | "waiting_for_mic"
  // test noise plays while the user sets the test volume
  | "level"
  | "phone_check"
  | "ready"
  | "measuring"
  | "spot_done"
  | "computing"
  | "result"
  | "applied"
  | "failed"
  | "cancelled"
  | "unknown";

export type RoomCorrectionErrorCode =
  | "no_volume_control"
  | "grouped_player"
  | "multi_channel_output"
  | "room_mode"
  | "quick"
  | "phase_unusable"
  | "no_capture"
  | "capture_lost"
  | "invalid_state"
  | "unknown_session"
  | "unknown_profile"
  | "unknown_variant"
  | "too_few_spots"
  | "playback_failed"
  | "analysis_failed"
  | "replaced"
  | "session_exists"
  | "invalid_calibration"
  | "no_pair_cancel"
  | "not_adjustable"
  | "unsaved_result"
  | "idle_closed"
  | "unknown";

export type RoomCorrectionIssueSeverity =
  // a note, the step counts
  | "info"
  // measure the step again, another try usually helps, or continue anyway
  | "repeat"
  // measure the step again after changing something such as the volume, or continue anyway
  | "refuse"
  | "unknown";

export type RoomCorrectionIssueCode =
  | "clipping"
  | "gain_control_compensated"
  | "gain_control_unchecked"
  | "gain_control_uncorrectable"
  | "impulse_noise"
  | "level_dependent"
  | "phone_moved"
  | "phone_unsteady"
  | "recording_hiccup"
  | "recording_repaired"
  | "same_spot"
  | "speaker_changed"
  | "speaker_limiter"
  | "speaker_not_heard"
  | "speaker_rate_unsteady"
  | "sudden_sound"
  | "too_noisy"
  | "unknown";

export type RoomCorrectionNoiseCause =
  "sudden_sounds" | "steady_noise" | "weak_speaker" | "unknown";

export type RoomCorrectionOption =
  // correct above the bass even from fewer than 3 spots
  | "full_range"
  // correct every measured frequency whatever its confidence, with wider limits
  | "strong_correction"
  // trust the microphone fully from 20 Hz to 20 kHz
  | "ignore_mic_limits"
  // cut the bass modes that ring alike at every spot
  | "ringing_correction"
  // lift broad dips every spot agrees on by up to 6 dB
  | "dip_lift"
  // let the stereo pair cancel the modes it can
  | "pair_cancel"
  // boost no bass where the speaker was seen to process its own bass
  | "respect_speaker_bass"
  // play overtones of the notes too deep for the speaker, next to the correction
  | "virtual_bass"
  | "unknown";

export type RoomCorrectionOptions = Partial<
  Record<RoomCorrectionOption, boolean>
>;

export type RoomCorrectionSpotStatus =
  // recorded, its analysis runs in the background
  | "analyzing"
  | "ok"
  // left out, by the user or by the result
  | "dropped"
  // to be measured again
  | "repeat"
  // refused, then left out of the result with continue anyway
  | "failed"
  | "unknown";

export type RoomCorrectionSpotHint =
  "seat" | "left" | "right" | "forward" | "back" | "room_other" | "unknown";

export type RoomCorrectionProgressStage =
  "measuring" | "analyzing" | "combining" | "designing" | "unknown";

export type RoomCorrectionCapturePlatform =
  "android" | "ios" | "desktop" | "unknown";

export type RoomCorrectionLevelHint =
  "not_heard" | "too_quiet" | "good" | "too_loud" | "unknown";

export type RoomCorrectionSoundPreset =
  | "neutral"
  | "warm"
  | "bright"
  // Neutral without following the speaker's own balance
  | "reference"
  | "unknown";

// Whether a player plays room correction and the saved correction it plays.
export interface RoomCorrectionSetting {
  // the player whose DSP config the asked player plays with, which owns the saved corrections
  player_id: string;
  enabled: boolean;
  // kept while room correction is off
  profile_id: string | null;
  // why room correction cannot play on the player as it is set up now, missing or null while it can
  unavailable_reason?: RoomCorrectionErrorCode | null;
}

// The sound a correction is designed for: a target preset with bass and treble on top.
export interface RoomCorrectionSound {
  preset: RoomCorrectionSoundPreset;
  // both in steps of 1.5 dB, at most 15 dB either way
  bass_db: number;
  treble_db: number;
}

// A sound with the design options a correction is designed with.
export interface RoomCorrectionDesign {
  sound: RoomCorrectionSound;
  options: RoomCorrectionOptions;
}

// a frequency range in Hz, lowest first
export type FrequencyRange = [number, number];

// What a version corrects, in short.
export interface RoomCorrectionSummary {
  // lowest and highest frequency, null when the version corrects nothing
  corrected_range_hz: FrequencyRange | null;
  // the gaps inside the corrected range that stay as they are
  unchanged_ranges_hz: FrequencyRange[];
}

// A saved room correction of a player.
export interface RoomCorrectionProfile {
  profile_id: string;
  name: string;
  // epoch seconds
  created_at: number;
  // the measurement it was saved from
  session_id: string;
  variant: RoomCorrectionVariant;
  sound: RoomCorrectionSound;
  options: RoomCorrectionOptions;
  // its bands can be downloaded as an Equalizer APO file
  equalizer_apo: boolean;
  // the recordings of its measurement can be downloaded
  recordings_kept: boolean;
}

// A stored microphone calibration file.
export interface RoomCorrectionCalibration {
  calibration_id: string;
  name: string;
}

// The client that records a session.
export interface RoomCorrectionCapture {
  connected: boolean;
  platform: RoomCorrectionCapturePlatform;
  model: string;
  // the microphone level, updated about once a second
  level_dbfs: number | null;
}

// How quiet the room was during the phone check.
export interface RoomCorrectionQuietCheck {
  ok: boolean;
}

// The quiet check while it records.
export interface RoomCorrectionQuietLive {
  // quiet enough below this, null without an earlier check to take it from
  limit_dbfs: number | null;
}

// How well the microphone heard the test signals of the phone check.
export interface RoomCorrectionLevelCheck {
  ok: boolean;
  // too_loud or too_quiet, null when the test volume is fine
  hint: RoomCorrectionLevelHint | null;
}

// Whether the microphone changes its own gain, which the measurement has to correct.
export interface RoomCorrectionSelfTest {
  ok: boolean;
  // the analysis corrected the microphone's gain changes
  compensated: boolean;
}

// The results of the phone check at the current test volume, all null before it ran.
export interface RoomCorrectionChecks {
  quiet: RoomCorrectionQuietCheck | null;
  // only while the quiet check records
  quiet_live: RoomCorrectionQuietLive | null;
  level: RoomCorrectionLevelCheck | null;
  // also null after the level check when it could not check the microphone's gain control
  self_test: RoomCorrectionSelfTest | null;
}

// A problem found in the recording of a measurement step.
export interface RoomCorrectionIssue {
  code: RoomCorrectionIssueCode;
  severity: RoomCorrectionIssueSeverity;
  channel: AudioChannel | null;
  // the earlier spot a same_spot issue matches, counts from 0
  spot: number | null;
  cause: RoomCorrectionNoiseCause | null;
  // each band the issue concerns: where the noise wins or the tone changes with the volume
  ranges_hz: FrequencyRange[] | null;
}

// A measured spot.
export interface RoomCorrectionSpot {
  // counts from 0
  index: number;
  status: RoomCorrectionSpotStatus;
  issues: RoomCorrectionIssue[];
}

// The test sweep the player plays now.
export interface RoomCorrectionSweep {
  channel: AudioChannel;
  // counts from 0
  repeat: number;
  repeats: number;
  // the seat's quieter sweep after the repeats of the first spot
  level_check: boolean;
}

// How well the microphone hears the test noise of the volume step, kept after it stops.
export interface RoomCorrectionLiveLevel {
  // the worst octave over the room's own noise
  snr_db: number;
  hint: RoomCorrectionLevelHint;
  seconds_left: number;
  // the noise stopped on its own after the time limit
  timed_out: boolean;
}

// How far the running work is.
export interface RoomCorrectionProgress {
  stage: RoomCorrectionProgressStage;
  // 0 to 1, of the stage or, while computing, of the whole computation
  fraction: number;
  // until the running work is done: a spot until its analysis, else the whole computation,
  // null without an estimate
  seconds_left: number | null;
  // until the running step is done: the recording while measuring, else the stage
  step_seconds_left: number | null;
}

// What a result offers of one version.
export interface RoomCorrectionVariantInfo {
  // why it is not offered, null when it is
  not_allowed: RoomCorrectionErrorCode | null;
}

// A bass mode that keeps sounding, before and after the ringing correction cuts it.
export interface RoomCorrectionRingingMode {
  freq_hz: number;
  channels: AudioChannel[];
  before_s: number;
  after_s: number;
}

// How late the bass of a speaker arrives at the seat compared to 2-8 kHz.
export interface RoomCorrectionChannelTiming {
  before_ms: number;
  // by timing version
  after_ms: Partial<Record<RoomCorrectionVariant, number>>;
}

// How the right speaker compares to the left one at the seat.
export interface RoomCorrectionCentering {
  // positive when the right speaker plays louder
  level_db: number;
  // positive when the right speaker arrives later
  delay_ms: number;
  // the versions hold the earlier speaker back, only in a seat session
  delay_applied: boolean;
}

// An early reflection the measured spots show, strong enough to point out.
export interface RoomCorrectionReflection {
  // how much longer its path is than the direct sound's
  extra_cm: number;
  // the speakers it follows
  channels: AudioChannel[];
  // how many of the measured spots showed it
  spots: number;
  spots_total: number;
}

// The energy over the first milliseconds at the first kept spot, in dB relative to the
// direct sound.
export interface RoomCorrectionEarlySound {
  ms: number[];
  db: number[];
}

// One speaker in the room before and after a version, its curves on the view's frequencies.
export interface RoomCorrectionRoomChannel {
  before_db: number[];
  // without the version's overall level change
  after_db: number[];
}

// The room before and after the selected version, for the view that explains the room.
export interface RoomCorrectionAboutRoom {
  freq_hz: number[];
  channels: Partial<Record<AudioChannel, RoomCorrectionRoomChannel>>;
}

// The result of a measurement, for its current sound and design options.
export interface RoomCorrectionResult {
  variants: Partial<Record<RoomCorrectionVariant, RoomCorrectionVariantInfo>>;
  // for the selected version
  summary: RoomCorrectionSummary;
  about_room: RoomCorrectionAboutRoom;
  // how many dB quieter each designed version plays than the player without correction
  quieter_db: Partial<Record<RoomCorrectionVariant, number>>;
  recommended: RoomCorrectionVariant;
  // the version picked on the result page, never off, designed first after the design changes
  selected: RoomCorrectionVariant;
  design: RoomCorrectionDesign;
  // the options that can change the design of this result now, in the order to show them
  available_options: RoomCorrectionOption[];
  default_options: RoomCorrectionOptions;
  // corrects only the bass, for the current options
  quick: boolean;
  // Neutral, Warm and Bright follow the speaker's own balance, else Neutral equals Reference
  follows_speaker: boolean;
  // null for a room measurement, a quick result, or timing that could not be measured
  timing: Partial<Record<AudioChannel, RoomCorrectionChannelTiming>> | null;
  ringing: RoomCorrectionRingingMode[];
  // null unless the session measured just a left and a right speaker
  centering: RoomCorrectionCentering | null;
  reflections: RoomCorrectionReflection[];
  // the speaker was seen to process its own bass
  speaker_bass: boolean;
  // per speaker, a speaker whose recording is too short is left out
  early_sound: Partial<Record<AudioChannel, RoomCorrectionEarlySound>>;
}

// A room correction session: a measurement, or a saved correction opened to change it.
export interface RoomCorrectionSession {
  session_id: string;
  player_id: string;
  mode: RoomCorrectionMode;
  // the speakers it measures
  channels: AudioChannel[];
  state: RoomCorrectionState;
  // from 0, a spot to measure again comes first
  next_spot: number;
  spots_recommended: number;
  // the result is computed once this many spots are measured
  spots_max: number;
  spot_hint: RoomCorrectionSpotHint;
  // the phone check passed, or the user continued past it
  phone_checked: boolean;
  // the commands of the measuring steps the session accepts now
  can_measure: boolean;
  can_set_volume: boolean;
  can_start_level: boolean;
  can_skip: boolean;
  can_continue_anyway: boolean;
  can_finish: boolean;
  // the volume the test signals play at, 0 in a session of profiles/edit
  volume: number;
  // seconds until the recommended spots are measured and analyzed, null before the phone
  // check passed and once measuring ended
  measurement_seconds_left: number | null;
  capture: RoomCorrectionCapture | null;
  calibration: RoomCorrectionCalibration | null;
  // started with keep_recordings: the server keeps its recordings for a while after it ends unsaved
  recordings_kept: boolean;
  checks: RoomCorrectionChecks;
  // the issues of the latest step
  issues: RoomCorrectionIssue[];
  spots: RoomCorrectionSpot[];
  sweep: RoomCorrectionSweep | null;
  live_level: RoomCorrectionLiveLevel | null;
  result: RoomCorrectionResult | null;
  // the saved correction a session of profiles/edit changes, null for a measurement
  profile_id: string | null;
  // the version the player previews, null while it plays its own sound
  preview: RoomCorrectionVariant | null;
  // a preview or design switch was accepted and is not heard yet
  preview_switching: boolean;
  // epoch seconds
  started_at: number;
  progress: RoomCorrectionProgress | null;
  // why the last step failed or the session ended, cleared once a step succeeds
  error: RoomCorrectionErrorCode | null;
}

// the files of a profile, the Equalizer APO text only for one with `equalizer_apo`
export type ProfileFile = "correction.wav" | "equalizer_apo.txt";

// The blind comparison has no models on the server: its commands and its
// `provider_event` carry these plain objects.

// One sound of a blind comparison: a version, with the options that differ from the result's.
export interface BlindSound {
  variant: RoomCorrectionVariant;
  options: RoomCorrectionOptions | null;
}

export type BlindLabel = "1" | "2";
export type BlindAnswer = BlindLabel | "same";

// what a finished or stopped blind block found, the sounds in the order they were started
export interface BlindResult {
  sounds: [BlindSound, BlindSound];
  // preference answers per sound
  picks: [number, number];
  // preference trials answered "same"
  same: number;
  // trials that played one sound under both labels, which count for neither
  identical: { trials: number; same: number };
  verdict: "prefers" | "no_preference" | "incomplete";
  // the index into sounds when the verdict is prefers
  preferred: 0 | 1 | null;
}

// A blind block compares one pair of sounds, the server keeps which label plays which.
export interface BlindBlock {
  // counts from 0, equals block_size once done
  trial_index: number;
  block_size: number;
  playing_label: BlindLabel | null;
  // the label's switch was accepted and is not heard yet
  switching: boolean;
  // how long each label plays without a switch before an answer counts
  min_listen_s: number;
  // blind/answer takes an answer now
  can_answer: boolean;
  done: boolean;
  // set once the block ends
  result: BlindResult | null;
}

export type BlindAction =
  | { kind: "start"; sounds: [BlindSound, BlindSound] }
  | { kind: "play"; label: BlindLabel }
  | { kind: "answer"; answer: BlindAnswer }
  | { kind: "stop" };
