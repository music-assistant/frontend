import { $t } from "@/plugins/i18n";
import { toRaw, type Component } from "vue";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpDown,
  AudioWaveform,
  Blend,
  ChevronsDownUp,
  Expand,
  Gauge,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Timer,
  Volume1,
  Waves,
} from "@lucide/vue";
import {
  ContentType,
  DSPFilterType,
  HighLowPassMode,
  type BalanceFilter,
  type CompressorFilter,
  type ConvolutionFilter,
  type CrossfeedFilter,
  type DSPConfig,
  type DSPFilter,
  type GainFilter,
  type HighLowPassFilter,
  type LoudnessFilter,
  type DelayFilter,
  type BassManagementFilter,
  type SafetyLimiterFilter,
  type ParametricEQBand,
  type ParametricEQFilter,
  type StereoWidthFilter,
  type ToneControlFilter,
  type TransposeFilter,
} from "@/plugins/api/interfaces";

// the codecs the server counts as lossless (ContentType.is_lossless there)
export const LOSSLESS_CODECS = new Set<string>([
  ContentType.FLAC,
  ContentType.ALAC,
  ContentType.WAV,
  ContentType.AIFF,
  ContentType.DSF,
  ContentType.WAVPACK,
  ContentType.WMALOSSLESS,
  ContentType.TAK,
  ContentType.APE,
  ContentType.TRUEHD,
  ContentType.RA_144,
  ContentType.PCM,
  ContentType.PCM_S16LE,
  ContentType.PCM_S24LE,
  ContentType.PCM_S32LE,
  ContentType.PCM_F32LE,
  ContentType.PCM_F64LE,
  ContentType.PCM_S16BE,
  ContentType.PCM_S24BE,
  ContentType.PCM_S32BE,
  ContentType.PCM_BLURAY,
  ContentType.PCM_DVD,
  ContentType.DSD_LSBF,
  ContentType.DSD_MSBF,
  ContentType.DSD_LSBF_PLANAR,
  ContentType.DSD_MSBF_PLANAR,
]);

export function sanitizeDSPPresetConfig(config: DSPConfig): DSPConfig {
  return {
    ...structuredClone(toRaw(config)),
    preset_id: null,
  };
}

/** Where a new filter goes: ahead of a Safety Limiter that ends the list. */
export function newFilterIndex(filters: DSPFilter[]): number {
  return filters.at(-1)?.type === DSPFilterType.SAFETY_LIMITER
    ? filters.length - 1
    : filters.length;
}

export function loudnessFilter(config: DSPConfig): LoudnessFilter | undefined {
  return config.filters.find(
    (filter): filter is LoudnessFilter =>
      filter.type === DSPFilterType.LOUDNESS,
  );
}

/** Where a new loudness filter goes: ahead of the first Safety Limiter or Compressor. */
export function loudnessInsertIndex(filters: DSPFilter[]): number {
  const index = filters.findIndex(
    (filter) =>
      filter.type === DSPFilterType.SAFETY_LIMITER ||
      filter.type === DSPFilterType.COMPRESSOR,
  );
  return index === -1 ? filters.length : index;
}

export function areDSPConfigsEqual(left: DSPConfig, right: DSPConfig): boolean {
  return (
    left.enabled === right.enabled &&
    (left.preset_id ?? null) === (right.preset_id ?? null) &&
    areDSPSettingsEqual(left, right)
  );
}

// Compares what a preset stores, so switching DSP on/off and the preset
// selection itself are left out.
export function areDSPSettingsEqual(
  left: DSPConfig,
  right: DSPConfig,
): boolean {
  return areDspFiltersEqual(left.filters, right.filters);
}

// The address query that opens the DSP settings page on a stage.
export const DSP_STAGE_QUERY_KEY = "stage";

/**
 * The position in a DSP config of a filter shown in the signal path, matched
 * by its settings, since the signal path leaves out filters that do nothing.
 *
 * :param filters: The filters of the player's DSP config.
 * :param filter: The filter the signal path shows.
 * :param occurrence: How many identical filters the signal path shows before it.
 * Returns undefined when the config holds no such filter, e.g. after an edit.
 */
export function dspFilterPosition(
  filters: DSPFilter[],
  filter: DSPFilter,
  occurrence: number,
): number | undefined {
  let seen = 0;
  for (const [position, candidate] of filters.entries()) {
    if (!areDspFilterEqual(candidate, filter)) continue;
    if (seen === occurrence) return position;
    seen += 1;
  }
  return undefined;
}

/**
 * The filter position an address query names, when the DSP config has it.
 *
 * :param value: The query value.
 * :param filterCount: The number of filters in the DSP config.
 */
export function parseDSPStage(
  value: unknown,
  filterCount: number,
): number | undefined {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return undefined;
  const position = Number(value);
  return position < filterCount ? position : undefined;
}

// Display label for a filter type. A high/low-pass edits as itself, so it
// reads its stored mode ("High-pass" / "Low-pass") rather than the generic
// type name used in the add-filter menu.
export function dspFilterTypeLabel(filter: DSPFilter): string {
  if (filter.type === DSPFilterType.HIGH_LOW_PASS) {
    return $t(`settings.dsp.high_low_pass.mode.${filter.mode}`);
  }
  return $t(`settings.dsp.types.${filter.type}`);
}

// Icon for a filter type. A high/low-pass has no entry of its own: it is one
// type with two directions, so its icon comes from the mode below.
const filterIcons: Partial<Record<DSPFilterType, Component>> = {
  [DSPFilterType.PARAMETRIC_EQ]: SlidersHorizontal,
  [DSPFilterType.TONE_CONTROL]: AudioWaveform,
  [DSPFilterType.GAIN]: Gauge,
  [DSPFilterType.BALANCE]: ArrowLeftRight,
  [DSPFilterType.TRANSPOSE]: ArrowUpDown,
  [DSPFilterType.STEREO_WIDTH]: Expand,
  [DSPFilterType.CROSSFEED]: Blend,
  [DSPFilterType.SAFETY_LIMITER]: ArrowDownToLine,
  [DSPFilterType.COMPRESSOR]: ChevronsDownUp,
  [DSPFilterType.CONVOLUTION]: Waves,
  [DSPFilterType.LOUDNESS]: Volume1,
  [DSPFilterType.DELAY]: Timer,
  [DSPFilterType.BASS_MANAGEMENT]: AudioWaveform,
};

export function dspFilterIcon(filter: DSPFilter): Component {
  // The response curve either rises or falls; an unknown mode falls through to
  // the neutral icon.
  if (filter.type === DSPFilterType.HIGH_LOW_PASS) {
    if (filter.mode === HighLowPassMode.LOW_PASS) return TrendingDown;
    if (filter.mode === HighLowPassMode.HIGH_PASS) return TrendingUp;
  }
  return filterIcons[filter.type] ?? SlidersHorizontal;
}

export function dspFilterText(filter: DSPFilter): string {
  let text = dspFilterTypeLabel(filter);
  if (filter.type !== DSPFilterType.PARAMETRIC_EQ) return text;

  const enabledBandsCount = filter.bands.filter((band) => band.enabled).length;
  text +=
    enabledBandsCount === 1
      ? ` (${$t("streamdetails.eq_band_count_singular")})`
      : ` (${$t("streamdetails.eq_band_count", [enabledBandsCount])})`;
  return text;
}

// Whether two filters have the same type and settings, on/off included.
export function areDspFilterEqual(left: DSPFilter, right: DSPFilter): boolean {
  if (left.type !== right.type || left.enabled !== right.enabled) {
    return false;
  }

  if (
    left.type === DSPFilterType.TONE_CONTROL &&
    right.type === DSPFilterType.TONE_CONTROL
  ) {
    return areToneControlFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.PARAMETRIC_EQ &&
    right.type === DSPFilterType.PARAMETRIC_EQ
  ) {
    return areParametricEqFiltersEqual(left, right);
  }
  if (left.type === DSPFilterType.GAIN && right.type === DSPFilterType.GAIN) {
    return areGainFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.BALANCE &&
    right.type === DSPFilterType.BALANCE
  ) {
    return areBalanceFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.TRANSPOSE &&
    right.type === DSPFilterType.TRANSPOSE
  ) {
    return areTransposeFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.SAFETY_LIMITER &&
    right.type === DSPFilterType.SAFETY_LIMITER
  ) {
    return areSafetyLimiterFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.COMPRESSOR &&
    right.type === DSPFilterType.COMPRESSOR
  ) {
    return areCompressorFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.HIGH_LOW_PASS &&
    right.type === DSPFilterType.HIGH_LOW_PASS
  ) {
    return areHighLowPassFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.CONVOLUTION &&
    right.type === DSPFilterType.CONVOLUTION
  ) {
    return areConvolutionFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.STEREO_WIDTH &&
    right.type === DSPFilterType.STEREO_WIDTH
  ) {
    return areStereoWidthFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.CROSSFEED &&
    right.type === DSPFilterType.CROSSFEED
  ) {
    return areCrossfeedFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.LOUDNESS &&
    right.type === DSPFilterType.LOUDNESS
  ) {
    return left.reference_volume === right.reference_volume;
  }
  if (left.type === DSPFilterType.DELAY && right.type === DSPFilterType.DELAY) {
    return areDelayFiltersEqual(left, right);
  }
  if (
    left.type === DSPFilterType.BASS_MANAGEMENT &&
    right.type === DSPFilterType.BASS_MANAGEMENT
  ) {
    return areBassManagementFiltersEqual(left, right);
  }
  return false;
}

function areDspFiltersEqual(left: DSPFilter[], right: DSPFilter[]): boolean {
  return (
    left.length === right.length &&
    left.every((filter, index) => areDspFilterEqual(filter, right[index]))
  );
}

function areToneControlFiltersEqual(
  left: ToneControlFilter,
  right: ToneControlFilter,
): boolean {
  return (
    left.bass_level === right.bass_level &&
    left.mid_level === right.mid_level &&
    left.treble_level === right.treble_level
  );
}

function areParametricEqFiltersEqual(
  left: ParametricEQFilter,
  right: ParametricEQFilter,
): boolean {
  return (
    left.preamp === right.preamp &&
    areNumberRecordsEqual(left.per_channel_preamp, right.per_channel_preamp) &&
    left.bands.length === right.bands.length &&
    left.bands.every((band, index) =>
      areParametricEqBandsEqual(band, right.bands[index]),
    )
  );
}

function areGainFiltersEqual(left: GainFilter, right: GainFilter): boolean {
  return left.gain === right.gain;
}

function areConvolutionFiltersEqual(
  left: ConvolutionFilter,
  right: ConvolutionFilter,
): boolean {
  return (
    left.ir_id === right.ir_id &&
    left.gain === right.gain &&
    areStringRecordsEqual(
      left.per_channel_irs ?? {},
      right.per_channel_irs ?? {},
    )
  );
}

function areDelayFiltersEqual(left: DelayFilter, right: DelayFilter): boolean {
  return areNumberRecordsEqual(left.distances ?? {}, right.distances ?? {});
}

function areBassManagementFiltersEqual(
  left: BassManagementFilter,
  right: BassManagementFilter,
): boolean {
  return left.frequency === right.frequency && left.lfe_gain === right.lfe_gain;
}

function areBalanceFiltersEqual(
  left: BalanceFilter,
  right: BalanceFilter,
): boolean {
  return left.balance === right.balance;
}

function areTransposeFiltersEqual(
  left: TransposeFilter,
  right: TransposeFilter,
): boolean {
  return left.semitones === right.semitones;
}

function areSafetyLimiterFiltersEqual(
  left: SafetyLimiterFilter,
  right: SafetyLimiterFilter,
): boolean {
  return left.ceiling === right.ceiling;
}

function areCompressorFiltersEqual(
  left: CompressorFilter,
  right: CompressorFilter,
): boolean {
  return (
    left.threshold === right.threshold &&
    left.ratio === right.ratio &&
    left.attack === right.attack &&
    left.release === right.release &&
    left.knee === right.knee &&
    left.makeup === right.makeup
  );
}

function areHighLowPassFiltersEqual(
  left: HighLowPassFilter,
  right: HighLowPassFilter,
): boolean {
  return (
    left.mode === right.mode &&
    left.frequency === right.frequency &&
    left.slope === right.slope &&
    (left.channel ?? "ALL") === (right.channel ?? "ALL")
  );
}

function areStereoWidthFiltersEqual(
  left: StereoWidthFilter,
  right: StereoWidthFilter,
): boolean {
  return left.width === right.width;
}

function areCrossfeedFiltersEqual(
  left: CrossfeedFilter,
  right: CrossfeedFilter,
): boolean {
  return (
    left.strength === right.strength && left.soundstage === right.soundstage
  );
}

function areParametricEqBandsEqual(
  left: ParametricEQBand,
  right: ParametricEQBand,
): boolean {
  return (
    left.frequency === right.frequency &&
    left.q === right.q &&
    left.gain === right.gain &&
    left.type === right.type &&
    left.enabled === right.enabled &&
    left.channel === right.channel
  );
}

function areNumberRecordsEqual(
  left: Record<string, number | undefined>,
  right: Record<string, number | undefined>,
): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => left[key] === right[key]);
}

function areStringRecordsEqual(
  left: Record<string, string | undefined>,
  right: Record<string, string | undefined>,
): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => left[key] === right[key]);
}

export function formatNumber(
  value: number,
  maximumFractionDigits: number,
  locale: string,
): string {
  return new Intl.NumberFormat(locale.replaceAll("_", "-"), {
    maximumFractionDigits,
  }).format(value);
}
