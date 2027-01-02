/** The furthest a row can drift out of focus, in pixels. */
const MAX_BLUR = 6;
/** The blur the farthest visible row gets, before the row is hidden. */
const FAR_BLUR = "blur(6px)";
/** Distance from the pin, in pitches, at which a row is fully hazed out. */
const HIDDEN_TRAVEL = 1.2;
/** A row never disappears entirely, so the sheet keeps its shape. */
const MIN_OPACITY = 0.05;
/** Rows above the pin fade a little faster than the rows still to come. */
const PAST_FALLOFF = 1.05;
const FUTURE_FALLOFF = 0.95;
/** The blur curve stays soft near the pin and steepens with distance. */
const BLUR_CURVE = 0.45;
/** Below this the blur is rounded away, so a sharp row keeps no filter. */
const BLUR_FLOOR = 0.15;

export type HazeStyle = Record<string, string | number>;

/**
 * The distance between rows, as the median gap between their centres. The
 * median ignores the larger gaps around instrumental breaks and stanza ends.
 */
export function medianPitch(centers: readonly number[]): number {
  const gaps: number[] = [];
  for (let index = 1; index < centers.length; index++) {
    const gap = centers[index] - centers[index - 1];
    if (Number.isFinite(gap) && gap > 0) gaps.push(gap);
  }
  gaps.sort((left, right) => left - right);
  return gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
}

/**
 * How far from the pin a row stays legible, in pixels.
 *
 * A sheet with a single row has no pitch to measure, so the viewport provides
 * a reach instead; without it a two-pixel scroll would hide that row.
 */
export function hazeReach(
  pitch: number,
  contextLines: number,
  viewportHeight: number,
): number {
  return Math.max(1, pitch * contextLines, viewportHeight / 6);
}

/**
 * The opacity and blur of a row from its distance to the viewport's pin.
 *
 * The haze is continuous with distance rather than a step per line index, so
 * the row under the pin is sharp while the others fall away smoothly. With
 * blur turned off, distance only changes opacity.
 */
export function hazeStyle(
  center: number,
  focus: number,
  reach: number,
  blurEnabled: boolean,
): HazeStyle {
  const rawTravel = Math.abs(center - focus) / reach;
  // Beyond the visible range a row is gone, not merely faint, so a long sheet
  // does not leave a field of ghost rows at its edges.
  if (rawTravel >= HIDDEN_TRAVEL) {
    return blurEnabled
      ? { opacity: 0, filter: FAR_BLUR }
      : { opacity: 0, filter: "none" };
  }
  const near = Math.min(1, rawTravel);
  const opacity =
    center < focus
      ? Math.max(MIN_OPACITY, 1 - PAST_FALLOFF * near)
      : Math.max(MIN_OPACITY, 1 - FUTURE_FALLOFF * near);
  if (!blurEnabled) return { opacity, filter: "none" };
  const blur = Math.min(MAX_BLUR, MAX_BLUR * Math.pow(near, BLUR_CURVE));
  const style: HazeStyle = { opacity };
  if (blur > BLUR_FLOOR) style.filter = `blur(${blur.toFixed(2)}px)`;
  return style;
}
