// The room correction models of the server (`music_assistant_models.room_correction`).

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

export type RoomCorrectionErrorCode = "unknown_profile" | "unknown";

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
}

// The sound a correction is designed for: a target preset with bass and treble on top.
export interface RoomCorrectionSound {
  preset: RoomCorrectionSoundPreset;
  // both in steps of 1.5 dB, at most 15 dB either way
  bass_db: number;
  treble_db: number;
}

// A saved room correction of a player.
export interface RoomCorrectionProfile {
  profile_id: string;
  name: string;
  // epoch seconds
  created_at: number;
  variant: RoomCorrectionVariant;
  sound: RoomCorrectionSound;
  // its bands can be downloaded as an Equalizer APO file
  equalizer_apo: boolean;
}

// the files of a profile, the Equalizer APO text only for one with `equalizer_apo`
export type ProfileFile = "correction.wav" | "equalizer_apo.txt";
