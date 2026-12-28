import type {
  RoomCorrectionOption,
  RoomCorrectionProfile,
  RoomCorrectionResult,
  RoomCorrectionSession,
  RoomCorrectionSound,
  RoomCorrectionState,
} from "@/composables/room-correction/types";
import api from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { PlayerType } from "@/plugins/api/interfaces";
import { $t, i18n } from "@/plugins/i18n";
import { formatNumber } from "./audioProcessing";

const HZ_PER_KHZ = 1000;
const MS_PER_SECOND = 1000;

// the states a session never leaves
export const ENDED_STATES: ReadonlySet<RoomCorrectionState> = new Set([
  "applied",
  "cancelled",
  "failed",
]);

function hasText(key: string): boolean {
  // English holds every key, other languages fall back to it
  return i18n.global.te(key, "en");
}

/** The text of a key built from a server value, or of the fallback key when this client has none for it. */
export function textOr(
  key: string,
  fallback: string,
  values: Record<string, unknown> = {},
): string {
  return $t(hasText(key) ? key : fallback, values);
}

/**
 * Text for a room correction error code.
 *
 * @param code The code; one without a text gets a general one.
 * @param about The session or the player the error is about.
 */
export function errorMessage(
  code: string | null,
  about?: Partial<
    Pick<RoomCorrectionSession, "player_id" | "profile_id">
  > | null,
): string {
  const key = errorKey(code, about?.player_id);
  // an adjust session measures nothing, so some errors read differently for it
  const adjustKey = `${key}_adjust`;
  if (about?.profile_id && i18n.global.te(adjustKey, "en")) {
    return $t(adjustKey);
  }
  return textOr(key, "room_correction.errors.unknown");
}

/** The room correction error code of a failed command, undefined when it has none. */
export function commandErrorCode(err: unknown): string | undefined {
  const code = err instanceof ApiCommandError ? err.data?.code : undefined;
  return typeof code === "string" ? code : undefined;
}

/** Waits for a command that ends something, which a server restart did already. */
export async function unlessGone(ending: Promise<unknown>) {
  try {
    await ending;
  } catch (err) {
    if (commandErrorCode(err) !== "unknown_session") throw err;
  }
}

/** Text for a failed room correction command of a player: this client's for a code it knows, else the server's. */
export function commandErrorMessage(err: unknown, playerId?: string): string {
  if (!(err instanceof ApiCommandError)) return errorMessage(null);
  const code = commandErrorCode(err);
  const key = errorKey(code, playerId);
  return code && hasText(key) ? $t(key) : err.message;
}

/** Adds to a text about a session that ends unsaved that its kept recordings stay, if it keeps any. */
export function withKeptRecordings(
  text: string,
  session: Pick<RoomCorrectionSession, "recordings_kept"> | null | undefined,
): string {
  return session?.recordings_kept
    ? $t("room_correction.kept_recordings_stay", { text })
    : text;
}

/** Whether a session holds the result of a measurement that is not saved yet. */
export function isUnsavedResult(
  session: Pick<RoomCorrectionSession, "state" | "profile_id">,
): boolean {
  return session.state === "result" && session.profile_id === null;
}

export function formatFrequency(hz: number): string {
  if (hz < HZ_PER_KHZ) return `${Math.round(hz)} Hz`;
  return `${formatNumber(hz / HZ_PER_KHZ, 1, i18n.global.locale.value)} kHz`;
}

export function variantTitle(variant: string): string {
  return $t(`room_correction.result.variants.${variant}.title`);
}

function soundSummary(sound: RoomCorrectionSound): string | null {
  const parts: string[] = [];
  const preset = `room_correction.sound.presets.${sound.preset}`;
  if (sound.preset !== "neutral" && hasText(preset)) parts.push($t(preset));
  if (sound.bass_db) {
    parts.push(
      $t("room_correction.sound.bass_value", [signedDb(sound.bass_db)]),
    );
  }
  if (sound.treble_db) {
    parts.push(
      $t("room_correction.sound.treble_value", [signedDb(sound.treble_db)]),
    );
  }
  return parts.length ? parts.join(", ") : null;
}

export function signedDb(value: number): string {
  // the sum turns the -0 that a small cut rounds to into 0
  const rounded = Math.round(value * 10) / 10 + 0;
  const text = formatNumber(rounded, 1, i18n.global.locale.value);
  return rounded > 0 ? `+${text}` : text;
}

/** When a profile was saved, its version and what differs from the neutral sound, for a list. */
export function profileDetails(
  profile: Pick<RoomCorrectionProfile, "created_at" | "variant" | "sound">,
): string {
  const saved = new Date(profile.created_at * MS_PER_SECOND);
  const parts = [
    saved.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year:
        saved.getFullYear() === new Date().getFullYear()
          ? undefined
          : "numeric",
    }),
  ];
  const version = `room_correction.result.variants.${profile.variant}.title`;
  if (hasText(version)) parts.push($t(version));
  const sound = soundSummary(profile.sound);
  if (sound) parts.push(sound);
  return parts.join(" · ");
}

/** The design options that can change this result now, in the server's order. */
export function designOptionKeys(
  result: Pick<RoomCorrectionResult, "available_options">,
): RoomCorrectionOption[] {
  return result.available_options.filter((key) =>
    hasText(`room_correction.options.${key}`),
  );
}

/** The design options the advanced settings show, all but the one beside the sound setting. */
export function advancedOptionKeys(
  result: Pick<RoomCorrectionResult, "available_options">,
): RoomCorrectionOption[] {
  return designOptionKeys(result).filter((key) => key !== "virtual_bass");
}

export function formatMeasuredAt(epochSeconds: number): string {
  return new Date(epochSeconds * MS_PER_SECOND).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** The key of the text of an error code, for the player it is about. */
function errorKey(code: string | null | undefined, playerId?: string): string {
  const key = `room_correction.errors.${code}`;
  // a set made of speakers has no output channels to set back to stereo
  return code === "multi_channel_output" &&
    playerId &&
    api.players[playerId]?.type === PlayerType.MULTI_CHANNEL
    ? `${key}_set`
    : key;
}
