import type { VueWrapper } from "@vue/test-utils";

/** Mount options that render the English fallback of a text. */
export const withFallbackTexts = {
  mocks: { $t: (_key: string, fallback: string) => fallback },
};

/** The button with exactly this text, if it is there. */
export function buttonWithText(wrapper: VueWrapper, text: string) {
  return wrapper.findAll("button").find((button) => button.text() === text);
}
