/**
 * Parsers for the binary frames of the server's visualizer data.
 *
 * Wire layout (big-endian): [type:1][timestamp:8 int64 µs][payload]
 * - type 16: loudness — uint16, 0 = -60 dB or less, 65535 = 0 dB
 * - type 17: beat — 1 flags byte, bit0 = downbeat
 * - type 19: spectrum — 64 × uint16 on the same scale, low to high
 * - type 20: peak — uint8 strength of an onset, 1 to 255
 * - type 22: waveform — nSamples × uint8 offset-binary samples (0x80 = zero)
 */

export const LOUDNESS_FRAME_TYPE = 16;
export const BEAT_FRAME_TYPE = 17;
export const SPECTRUM_FRAME_TYPE = 19;
export const PEAK_FRAME_TYPE = 20;
export const WAVEFORM_FRAME_TYPE = 22;

export interface WaveformFrame {
  kind: "waveform";
  timestampUs: number;
  samples: Uint8Array;
}

export interface SpectrumFrame {
  kind: "spectrum";
  timestampUs: number;
  // the level of each band, 0 (-60 dB or less) to 1 (0 dB)
  levels: Float32Array<ArrayBuffer>;
}

export interface LoudnessFrame {
  kind: "loudness";
  timestampUs: number;
  // on the scale of the spectrum's levels
  level: number;
}

export interface PeakFrame {
  kind: "peak";
  timestampUs: number;
  // 0 to 1
  strength: number;
}

export interface BeatFrame {
  kind: "beat";
  timestampUs: number;
  isDownbeat: boolean;
}

export type VisualizerBinaryFrame =
  WaveformFrame | SpectrumFrame | LoudnessFrame | PeakFrame | BeatFrame;

const HEADER_BYTES = 9;
const SPECTRUM_BANDS = 64;
const LEVEL_MAX = 65535;
const STRENGTH_MAX = 255;

/**
 * Parse one binary message. Returns null for malformed or unknown frames.
 */
export function parseVisualizerBinary(
  buffer: ArrayBuffer,
  nSamples: number,
): VisualizerBinaryFrame | null {
  if (buffer.byteLength < HEADER_BYTES) return null;
  const view = new DataView(buffer);
  const frameType = view.getUint8(0);
  // int64 µs timestamps stay far below Number.MAX_SAFE_INTEGER in practice
  const timestampUs = Number(view.getBigInt64(1, false));

  if (frameType === WAVEFORM_FRAME_TYPE) {
    if (buffer.byteLength !== HEADER_BYTES + nSamples) return null;
    return {
      kind: "waveform",
      timestampUs,
      samples: new Uint8Array(buffer, HEADER_BYTES),
    };
  }
  if (frameType === SPECTRUM_FRAME_TYPE) {
    if (buffer.byteLength !== HEADER_BYTES + SPECTRUM_BANDS * 2) return null;
    return {
      kind: "spectrum",
      timestampUs,
      levels: Float32Array.from(
        { length: SPECTRUM_BANDS },
        (_, band) => view.getUint16(HEADER_BYTES + band * 2, false) / LEVEL_MAX,
      ),
    };
  }
  if (frameType === LOUDNESS_FRAME_TYPE) {
    if (buffer.byteLength !== HEADER_BYTES + 2) return null;
    return {
      kind: "loudness",
      timestampUs,
      level: view.getUint16(HEADER_BYTES, false) / LEVEL_MAX,
    };
  }
  if (frameType === PEAK_FRAME_TYPE) {
    if (buffer.byteLength !== HEADER_BYTES + 1) return null;
    return {
      kind: "peak",
      timestampUs,
      strength: view.getUint8(HEADER_BYTES) / STRENGTH_MAX,
    };
  }
  if (frameType === BEAT_FRAME_TYPE) {
    if (buffer.byteLength !== HEADER_BYTES + 1) return null;
    return {
      kind: "beat",
      timestampUs,
      isDownbeat: (view.getUint8(HEADER_BYTES) & 1) === 1,
    };
  }
  return null;
}
