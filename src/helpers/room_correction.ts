import type {
  RoomCorrectionProfile,
  RoomCorrectionSound,
} from "@/composables/room-correction/types";
import { ApiCommandError } from "@/plugins/api/errors";
import { $t, i18n } from "@/plugins/i18n";
import { formatNumber } from "./audioProcessing";

const MS_PER_SECOND = 1000;

function hasText(key: string): boolean {
  // English holds every key, other languages fall back to it
  return i18n.global.te(key, "en");
}

/** The text of a key built from a server value, or of the fallback key when this client has none for it. */
function textOr(
  key: string,
  fallback: string,
  values: Record<string, unknown> = {},
): string {
  return $t(hasText(key) ? key : fallback, values);
}

export function errorMessage(code: string | null): string {
  return textOr(
    `room_correction.errors.${code}`,
    "room_correction.errors.unknown",
  );
}

/** The room correction error code of a failed command, undefined when it has none. */
function commandErrorCode(err: unknown): string | undefined {
  const code = err instanceof ApiCommandError ? err.data?.code : undefined;
  return typeof code === "string" ? code : undefined;
}

/** Text for a failed room correction command: this client's for a code it knows, else the server's. */
export function commandErrorMessage(err: unknown): string {
  if (!(err instanceof ApiCommandError)) return errorMessage(null);
  const code = commandErrorCode(err);
  const key = `room_correction.errors.${code}`;
  return code && hasText(key) ? $t(key) : err.message;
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

function signedDb(value: number): string {
  const text = formatNumber(value, 1, i18n.global.locale.value);
  return value > 0 ? `+${text}` : text;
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
