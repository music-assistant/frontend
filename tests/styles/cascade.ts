/**
 * Helpers for the tests that assert which of two competing CSS rules wins.
 *
 * Most of them read the winning value back off getComputedStyle. Where that
 * cannot settle it — the raw source these tests inject carries no scope hash,
 * and happy-dom never expands an inset shorthand — the rules are weighed by
 * ranking their selectors instead.
 */

/**
 * The compound Vue's compiler adds to every selector in a scoped block.
 *
 * The raw source these tests read carries no [data-v-hash], so a selector that
 * ships scoped has to be credited with it by hand before the ranks compare.
 */
export const SCOPE_COMPOUND = 1;

/**
 * The contents of every `<style>` block in a component's source, in the order
 * it declares them.
 *
 * vitest only compiles the stylesheets under src/styles, so a component's own
 * rules have to be lifted straight out of its source to be asserted on.
 */
export function styleBlocks(source: string) {
  return [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(
    (match) => match[1],
  );
}

/**
 * The selectors in `styles` that set `property` and land on `element`.
 *
 * A rule may carry a selector list, of which only some parts reach the element,
 * so the parts are returned one by one rather than as the whole selector text.
 */
export function selectorsSetting(
  styles: HTMLStyleElement,
  element: Element,
  property: string,
) {
  return [...(styles.sheet?.cssRules ?? [])]
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
    .filter((rule) => rule.style.getPropertyValue(property) !== "")
    .flatMap((rule) => splitSelectorList(rule.selectorText))
    .filter((selector) => element.matches(selector));
}

/**
 * Whether `styles` declares `property` on `selector` as !important, or
 * undefined when it carries no rule with exactly that selector.
 *
 * A rank only settles which rule wins within one importance level, so the tests
 * that lean on it check the utility they out-rank is !important to begin with.
 */
export function utilityPriority(
  styles: HTMLStyleElement,
  selector: string,
  property: string,
) {
  return [...(styles.sheet?.cssRules ?? [])]
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
    .find((rule) => rule.selectorText === selector)
    ?.style.getPropertyPriority(property);
}

/**
 * How specific `selector` is, counted in class-level compounds.
 *
 * Comparable only between selectors that carry no id and no element name, which
 * is what every caller weighs against each other.
 */
export function rank(selector: string) {
  // :where() is what global.css reaches for to contribute no specificity at
  // all, so it drops out before anything is counted
  return (
    selector
      .replace(/:where\([^)]*\)/g, "")
      .match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) ?? []
  ).length;
}

/**
 * The selectors of a selector list, split only on its own commas: not on one
 * inside a pseudo-class such as :is(), or escaped in a class name.
 */
function splitSelectorList(list: string) {
  const selectors: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < list.length; index++) {
    const char = list[index];
    if (char === "\\") index++;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === "," && depth === 0) {
      selectors.push(list.slice(start, index).trim());
      start = index + 1;
    }
  }
  selectors.push(list.slice(start).trim());
  return selectors;
}
