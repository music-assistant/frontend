/**
 * Motion shared by the timeline's drag and taps: a small bounce, and none at
 * all for people who ask for reduced motion.
 */

/** The bounce used for things sliding into place. */
export const RUBBER = "cubic-bezier(.34,1.46,.64,1)";

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

/** A tiny tick on phones that support it (Android); others ignore it. */
export function buzz(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Vibration is a nicety only.
  }
}

/** The small squash a card makes as it lands. */
export function landingSquash(element: HTMLElement | null | undefined): void {
  if (!element || prefersReducedMotion() || !element.animate) return;
  element.animate(
    [
      { transform: "scale(1.02,.95)" },
      { transform: "scale(.995,1.012)" },
      { transform: "none" },
    ],
    { duration: 340, easing: "ease-out" },
  );
}

/**
 * Moves elements from where they were to where `mutate` puts them, with the
 * same bounce. `mutate` may be async (e.g. wait for Vue to re-render).
 */
export async function flip(
  elements: () => HTMLElement[],
  mutate: () => Promise<void> | void,
): Promise<void> {
  if (prefersReducedMotion()) {
    await mutate();
    return;
  }
  const before = new Map(
    elements().map((element) => [element, element.getBoundingClientRect().top]),
  );
  await mutate();
  for (const element of elements()) {
    const top = before.get(element);
    if (top === undefined || !element.animate) continue;
    const delta = top - element.getBoundingClientRect().top;
    if (Math.abs(delta) < 1) continue;
    element.animate(
      [{ transform: `translateY(${delta}px)` }, { transform: "none" }],
      { duration: 440, easing: RUBBER },
    );
  }
}
