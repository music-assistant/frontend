import en from "@/translations/en.json";
import { createI18n, type I18nOptions, type PluralizationRule } from "vue-i18n";

export interface LocaleOption {
  value: string;
  label: string;
}

const FALLBACK_LOCALE = "en";

// A chunk per language, so a client only downloads the one it shows.
const messageLoaders = Object.fromEntries(
  Object.entries(
    import.meta.glob<Partial<typeof en>>(
      ["../translations/*.json", "!../translations/en.json"],
      { import: "default" },
    ),
  ).map(([path, load]) => [path.replace(/^.*\/|\.json$/g, ""), load]),
);

/** Every locale we ship, loaded or not. */
export const AVAILABLE_LOCALES: readonly string[] = [
  FALLBACK_LOCALE,
  ...Object.keys(messageLoaders),
].sort();

export function canonicalizeLocale(locale: string): string {
  const normalizedLocale = locale.trim().replaceAll("_", "-");
  try {
    return Intl.getCanonicalLocales(normalizedLocale)[0] ?? normalizedLocale;
  } catch {
    return normalizedLocale;
  }
}

export function getLocaleDisplayName(
  locale: string,
  displayLocale: string,
): string {
  const canonicalLocale = canonicalizeLocale(locale);
  if (typeof Intl.DisplayNames !== "function") return canonicalLocale;

  try {
    const displayNames = new Intl.DisplayNames(
      [canonicalizeLocale(displayLocale)],
      {
        type: "language",
        fallback: "code",
        languageDisplay: "dialect",
      },
    );
    return displayNames.of(canonicalLocale) ?? canonicalLocale;
  } catch {
    return canonicalLocale;
  }
}

export function getLocaleOptions(
  locales: readonly string[],
  displayLocale: string,
): LocaleOption[] {
  const options = locales.map((locale) => ({
    value: locale,
    label: getLocaleDisplayName(locale, displayLocale),
  }));

  try {
    const collator = new Intl.Collator(canonicalizeLocale(displayLocale), {
      sensitivity: "base",
    });
    return options.sort(
      (a, b) =>
        collator.compare(a.label, b.label) ||
        collator.compare(a.value, b.value),
    );
  } catch {
    return options.sort(
      (a, b) =>
        a.label.localeCompare(b.label) || a.value.localeCompare(b.value),
    );
  }
}

/**
 * Resolve an incoming locale string to the best available translation key.
 *
 * Accepts either separator (BCP-47 `en-AU` from `navigator.language`, or POSIX
 * `en_AU` as our files are named) and any number of subtags. It normalizes both
 * sides to a separator-agnostic, lowercased key, then walks the subtag chain from
 * most specific to least specific (`zh-Hans-CN` → `zh-Hans` → `zh`), returning the
 * real available key in its original casing. Falls back to `en` when nothing matches.
 */
export function resolveLocale(
  requestedLocale: string,
  availableLocales: readonly string[],
): string {
  // Collapse separator + casing so BCP-47 and POSIX compare equal: "en_AU"/"en-AU" → "en-au"
  const toComparableKey = (locale: string) =>
    locale.toLowerCase().replace(/[-_]/g, "-");

  // Map every available file back from its comparable key to its real name: "zh-cn" → "zh_CN"
  const localeByComparableKey = new Map(
    availableLocales.map((locale) => [toComparableKey(locale), locale]),
  );

  const subtags = toComparableKey(requestedLocale).split("-"); // "zh-Hans-CN" → ["zh","hans","cn"]

  // Candidate keys from most to least specific: ["zh-hans-cn", "zh-hans", "zh"]
  const candidateKeys = subtags.map((_, index) =>
    subtags.slice(0, subtags.length - index).join("-"),
  );

  // First candidate that maps to a shipped file, in its original casing, e.g. "zh_CN"
  const matchedLocale = candidateKeys
    .map((candidateKey) => localeByComparableKey.get(candidateKey))
    .find((locale) => locale !== undefined);

  return matchedLocale ?? FALLBACK_LOCALE; // nothing shipped for this language → fall back to English
}

/**
 * The locale to show before anyone has signed in: the language saved in this
 * browser, or else the browser's own.
 */
export function getStartLocale(): string {
  // TODO: Remove localStorage fallback once migration period is over (language moved to user preferences)
  const savedLanguage =
    localStorage.getItem("frontend.settings.language") || "auto";
  return resolveLocale(
    savedLanguage === "auto" ? navigator.language : savedLanguage,
    AVAILABLE_LOCALES,
  );
}

let requestedLocale = FALLBACK_LOCALE;

/**
 * Show the interface in one of the `AVAILABLE_LOCALES`, loading it when needed.
 *
 * Of overlapping calls the last one wins. A locale that fails to load leaves
 * the current one in place, so the returned promise never rejects.
 */
export async function switchLocale(locale: string): Promise<void> {
  requestedLocale = locale;
  try {
    if (!i18n.global.availableLocales.includes(locale)) {
      i18n.global.setLocaleMessage(locale, await messageLoaders[locale]());
    }
  } catch (error) {
    console.error(`[i18n] Failed to load the ${locale} translations:`, error);
    return;
  }
  if (locale === requestedLocale) i18n.global.locale.value = locale;
}

// Slovak and Serbian messages carry one|few|other forms; the default rule
// reads three forms as zero|one|other, so pick the form via CLDR instead.
// TODO: vue-i18n v12 does this itself via Intl.PluralRules, but only for BCP-47
// locale keys (sk-SK, not sk_SK). Drop these rules once we upgrade and map the keys.
function oneFewOtherRule(locale: string): PluralizationRule {
  const rules = new Intl.PluralRules(locale);
  return (choice, choicesLength, orgRule) => {
    if (choicesLength !== 3) return orgRule!(choice, choicesLength);
    const category = rules.select(Math.abs(choice));
    if (category === "one") return 0;
    return category === "few" ? 1 : 2;
  };
}

const messages: I18nOptions["messages"] = { [FALLBACK_LOCALE]: en };

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: FALLBACK_LOCALE,
  fallbackLocale: FALLBACK_LOCALE,
  missingWarn: false,
  fallbackWarn: false,
  silentTranslationWarn: true,
  messages,
  pluralRules: {
    sk_SK: oneFewOtherRule("sk"),
    sr: oneFewOtherRule("sr"),
    sr_Latn: oneFewOtherRule("sr"),
  },
});

// @ts-ignore
const $t = i18n.global.t;

export { $t, i18n };
