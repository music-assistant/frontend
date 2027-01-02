/** What the server knows of the whole item a player plays, null where it does not. */
export interface TrackInfo {
  // the moment its start is heard, or would have been, on the server's clock
  startUs: number | null;
  // how long it takes, in seconds
  duration: number | null;
  bpm: number | null;
  beatsPerBar: number | null;
  key: string | null;
  mode: "major" | "minor" | null;
  // how these go over the whole item, in steps of equal length, from 0 to 1
  energy: Float32Array<ArrayBuffer> | null;
  bass: Float32Array<ArrayBuffer> | null;
  vocals: Float32Array<ArrayBuffer> | null;
}

const STEP_MAX = 255;

/** Parse the payload of a track message. What is missing or malformed is null. */
export function parseTrackInfo(payload: Record<string, unknown>): TrackInfo {
  const { key, mode } = payload;
  return {
    startUs: numberOrNull(payload.start_us),
    duration: numberOrNull(payload.duration),
    bpm: numberOrNull(payload.bpm),
    beatsPerBar: numberOrNull(payload.beats_per_bar),
    key: typeof key === "string" ? key : null,
    mode: mode === "major" || mode === "minor" ? mode : null,
    energy: curveOrNull(payload.energy),
    bass: curveOrNull(payload.bass),
    vocals: curveOrNull(payload.vocals),
  };
}

const numberOrNull = (value: unknown): number | null =>
  typeof value === "number" ? value : null;

const curveOrNull = (value: unknown): Float32Array<ArrayBuffer> | null =>
  Array.isArray(value)
    ? Float32Array.from(value, (step) => step / STEP_MAX)
    : null;
