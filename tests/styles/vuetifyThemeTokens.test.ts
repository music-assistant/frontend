// Vuetify's runtime theme stylesheet also defines .bg-<key> (which forces the
// on-<key> text colour) and .text-<key>, and as it is injected after the bundle
// it wins the !important tie against the Tailwind utility of the same name.
// Every colour both define therefore has to resolve to the same value.
import vuetify from "@/plugins/vuetify";
import css from "@/styles/style.css?raw";
import { describe, expect, it } from "vitest";

// Shared names whose Tailwind token carries no theme-level value, so there is
// nothing to compare: the fullscreen player sets --overlay-bg per palette. The
// bare class still collides, so use bg-overlay only through a variant.
const UNTHEMED_TOKENS = ["overlay"];

const THEMES = ["light", "dark"] as const;

const declarations = css.replace(/\/\*[\s\S]*?\*\//g, "");
const tailwindColors = colorTokens(block("@theme inline"));
const lightTokens = customProperties(block(":root"));
const darkTokens = { ...lightTokens, ...customProperties(block(".dark")) };
// Vuetify emits a utility for a key defined in any of its themes
const vuetifyKeys = THEMES.flatMap((theme) =>
  Object.keys(vuetify.theme.computedThemes.value[theme].colors),
);
const sharedKeys = Object.keys(tailwindColors).filter(
  (key) => vuetifyKeys.includes(key) && !UNTHEMED_TOKENS.includes(key),
);

describe("Vuetify theme colours", () => {
  for (const theme of THEMES) {
    const vuetifyColors = vuetify.theme.computedThemes.value[theme].colors;
    const tokens = theme === "dark" ? darkTokens : lightTokens;

    it(`match the Tailwind tokens of the same name in ${theme}`, () => {
      expect(sharedKeys).toContain("secondary");
      for (const key of sharedKeys) {
        expect(normalize(vuetifyColors[key]), key).toBe(
          normalize(tokens[tailwindColors[key]]),
        );
      }
    });

    it(`force the Tailwind foreground of the same name in ${theme}`, () => {
      for (const key of sharedKeys) {
        const foreground =
          tailwindColors[
            key === "background" ? "foreground" : `${key}-foreground`
          ];
        if (!foreground) continue;
        expect(normalize(vuetifyColors[`on-${key}`]), `on-${key}`).toBe(
          normalize(tokens[foreground]),
        );
      }
    });
  }

  it("only skip names that have no theme-level Tailwind value", () => {
    for (const key of UNTHEMED_TOKENS) {
      expect(lightTokens[tailwindColors[key]], key).toBeUndefined();
      expect(darkTokens[tailwindColors[key]], key).toBeUndefined();
    }
  });
});

/** The body of the first rule whose prelude is exactly `prelude`. */
function block(prelude: string): string {
  const start = declarations.search(
    new RegExp(`(^|[}\\s])${prelude.replace(/[.*]/g, "\\$&")}\\s*\\{`),
  );
  const open = declarations.indexOf("{", start);
  return declarations.slice(open + 1, declarations.indexOf("}", open));
}

/** Each `--name: value` declaration in `body`, keyed by name. */
function customProperties(body: string): Record<string, string> {
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
      name,
      value.trim(),
    ]),
  );
}

/** Tailwind colour names mapped to the custom property they read. */
function colorTokens(body: string): Record<string, string> {
  return Object.fromEntries(
    [...body.matchAll(/--color-([\w-]+):\s*var\(--([\w-]+)\)/g)].map(
      ([, key, token]) => [key, token],
    ),
  );
}

/** Lowercase six-digit hex, so #FFF, #ffffff and #ffffffff compare equal. */
function normalize(color: string | undefined): string | undefined {
  if (!color) return color;
  const hex = color
    .trim()
    .toLowerCase()
    .replace(/^#(\w)(\w)(\w)$/, "#$1$1$2$2$3$3");
  return /^#[0-9a-f]{6}ff$/.test(hex) ? hex.slice(0, 7) : hex;
}
