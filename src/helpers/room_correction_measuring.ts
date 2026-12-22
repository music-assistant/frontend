import type {
  FrequencyRange,
  RoomCorrectionIssue,
  RoomCorrectionSession,
} from "@/composables/room-correction/types";
import { $t } from "@/plugins/i18n";
import { ENDED_STATES, formatFrequency, textOr } from "./room_correction";

// the causes of a noisy spot whose text names the frequencies the noise covers
const RANGED_NOISE_CAUSES: ReadonlySet<string> = new Set([
  "steady_noise",
  "weak_speaker",
]);
const BASS_MAX_HZ = 250;
const TREBLE_MIN_HZ = 2000;
const SECONDS_PER_MINUTE = 60;

type SoundBand = "bass" | "midrange" | "treble";

export function issueMessage(
  issue: RoomCorrectionIssue,
  session: Pick<RoomCorrectionSession, "mode" | "spots">,
): string {
  let code: string = issue.code;
  const ranges = issue.ranges_hz ?? [];
  if (code === "too_noisy" && issue.cause === "sudden_sounds") {
    code = "too_noisy_sudden_sounds";
  } else if (
    code === "too_noisy" &&
    issue.cause &&
    RANGED_NOISE_CAUSES.has(issue.cause) &&
    ranges.length
  ) {
    code = `too_noisy_${issue.cause}`;
  } else if (code === "too_noisy" && issue.severity === "info") {
    // the quiet check notes a short noise, a spot in a noisy room needs another try
    code = "too_noisy_quiet_check";
  }
  if (code === "same_spot" && session.mode === "room") code = "same_spot_room";
  if (code === "speaker_limiter" && issue.severity === "repeat") {
    // the server takes a new test volume only until a spot is kept or being checked
    const volumeFixed = session.spots.some(
      (spot) => spot.status === "ok" || spot.status === "analyzing",
    );
    code = volumeFixed
      ? "speaker_limiter_repeat_kept"
      : "speaker_limiter_repeat";
  }
  const band = code === "level_dependent" ? soundBand(ranges) : null;
  if (code === "level_dependent" && !band) code = "level_dependent_any";
  return textOr(
    `room_correction.issues.${code}`,
    "room_correction.issues.unknown",
    {
      speaker: speakerName(issue.channel),
      // spots count from 0 on the wire and from 1 on screen
      spot: issue.spot === null ? "" : issue.spot + 1,
      band: band ? $t(`room_correction.sound_bands.${band}`) : "",
      low: ranges.length ? formatFrequency(ranges[0][0]) : "",
      high: ranges.length ? formatFrequency(ranges.at(-1)![1]) : "",
    },
  );
}

// the one part of the sound a change lies in, null when it spans several
function soundBand(ranges: FrequencyRange[]): SoundBand | null {
  const bands = new Set(
    ranges.flat().map((hz): SoundBand => {
      if (hz < BASS_MAX_HZ) return "bass";
      return hz < TREBLE_MIN_HZ ? "midrange" : "treble";
    }),
  );
  return bands.size === 1 ? [...bands][0] : null;
}

/** Translation key suffix of the texts that differ for a microphone on a stand, as a desktop capture uses. */
export function micSuffix(
  session?: Pick<RoomCorrectionSession, "capture"> | null,
): string {
  return session?.capture?.platform === "desktop" ? "_mic" : "";
}

/** Translation key suffix of the texts that name the device which measures. */
export function deviceSuffix(
  session?: Pick<RoomCorrectionSession, "capture"> | null,
): string {
  // until a microphone connects nothing tells which device it is
  return session?.capture ? micSuffix(session) : "_other";
}

/** Whether a session takes a calibration file now: before a spot is kept, and for a phone, which the file does not describe, only to drop one. */
export function takesCalibration(
  session: Pick<
    RoomCorrectionSession,
    "can_set_volume" | "capture" | "calibration"
  >,
): boolean {
  const capture = session.capture;
  return (
    session.can_set_volume &&
    (!capture?.connected ||
      capture.platform === "desktop" ||
      session.calibration !== null)
  );
}

/** What the microphone check advises for the test volume, null when it is fine. */
export function volumeAdvice(
  session: Pick<RoomCorrectionSession, "checks">,
): string | null {
  const hint = session.checks.level?.hint;
  return hint === "too_loud" || hint === "too_quiet"
    ? $t(`room_correction.volume.${hint}`)
    : null;
}

export function speakerName(channel: string | null): string {
  return $t(`room_correction.speakers.${channel ?? "ALL"}`);
}

/** How long something still takes, null without an estimate. */
export function timeLeftText(seconds: number | null): string | null {
  if (seconds === null) return null;
  return seconds < SECONDS_PER_MINUTE
    ? $t("room_correction.progress.seconds_left", [Math.max(seconds, 1)])
    : $t("room_correction.progress.minutes_left", [
        Math.round(seconds / SECONDS_PER_MINUTE),
      ]);
}

/** The microphone level in dBFS while a capture client is connected, null otherwise. */
export function captureLevel(
  session: Pick<RoomCorrectionSession, "capture">,
): number | null {
  return session.capture?.connected ? session.capture.level_dbfs : null;
}

/**
 * Whether a session's update shows that it recorded something. The volume step's noise is
 * recorded once it ends, not when the session ends or the step fails while it plays.
 */
export function hasRecorded(
  current: RoomCorrectionSession,
  before?: RoomCorrectionSession | null,
): boolean {
  const noiseEnded =
    before?.session_id === current.session_id &&
    before.state === "level" &&
    current.state !== "level" &&
    !ENDED_STATES.has(current.state) &&
    !current.error;
  // the microphone check starts with a few seconds of silence, its first recording
  const silenceRecorded =
    current.state === "phone_check" && !current.checks.quiet_live;
  return (
    noiseEnded ||
    silenceRecorded ||
    current.checks.quiet !== null ||
    current.spots.length > 0
  );
}

export type MeasuringScreen = "mic" | "volume" | "check" | "spots";

/** The screen a session shows before its result. */
export function measuringScreen(
  session: Pick<
    RoomCorrectionSession,
    "state" | "capture" | "phone_checked" | "issues" | "checks"
  >,
  settingVolume: boolean,
  backAtSpot = false,
): MeasuringScreen {
  const { state } = session;
  const idle = state === "ready" || state === "spot_done";
  const busy = state === "measuring" || state === "computing";
  const atSpot = idle && (session.phone_checked || backAtSpot);
  if (!settingVolume && (busy || atSpot)) {
    return "spots";
  }
  if (!session.capture?.connected) return "mic";
  if (state === "level" || settingVolume) return "volume";
  if (!idle) return "check";
  // a refused check stays on screen until the user starts the noise again
  const refused = session.issues.some((issue) => issue.severity !== "info");
  return session.checks.quiet === null || !refused ? "volume" : "check";
}
