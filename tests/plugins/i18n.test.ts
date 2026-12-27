import { readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AVAILABLE_LOCALES,
  canonicalizeLocale,
  getLocaleDisplayName,
  getStartLocale,
  i18n,
  resolveLocale,
  switchLocale,
} from "@/plugins/i18n";

const { slowDownload } = vi.hoisted(() => ({
  slowDownload: Promise.withResolvers<void>(),
}));

vi.mock("@/translations/es.json", async () => {
  await slowDownload.promise;
  return { default: {} };
});

vi.mock("@/translations/fr.json", () => {
  throw new Error("offline");
});

// Mirrors the real translation filenames (POSIX `ll_CC` convention, as shipped by Lokalise).
const AVAILABLE = [
  "en",
  "en_AU",
  "en_GB",
  "zh_CN",
  "pt_BR",
  "pt_PT",
  "sr",
  "sr_Latn",
  "fr",
  "es",
];

describe("resolveLocale", () => {
  it("matches an exact POSIX key", () => {
    expect(resolveLocale("en_AU", AVAILABLE)).toBe("en_AU");
  });

  it("matches a BCP-47 (hyphen) input against a POSIX file", () => {
    expect(resolveLocale("en-AU", AVAILABLE)).toBe("en_AU");
    expect(resolveLocale("zh-CN", AVAILABLE)).toBe("zh_CN");
  });

  it("is case-insensitive and returns the real filename casing", () => {
    expect(resolveLocale("EN-au", AVAILABLE)).toBe("en_AU");
    expect(resolveLocale("zh_cn", AVAILABLE)).toBe("zh_CN");
  });

  it("falls back down the subtag chain to the base language", () => {
    // No `zh_TW` file → should not match Simplified, falls through to English.
    expect(resolveLocale("zh-TW", AVAILABLE)).toBe("en");
    // No `en_US` file, but `en` exists → base-language match.
    expect(resolveLocale("en-US", AVAILABLE)).toBe("en");
  });

  it("walks an intermediate subtag before the base language", () => {
    // "zh-Hans-CN" → "zh-hans-cn" (miss) → "zh-hans" (miss) → "zh" (miss) → "en".
    expect(resolveLocale("zh-Hans-CN", AVAILABLE)).toBe("en");
    // "sr-Latn-RS" → "sr-latn-rs" (miss) → "sr-latn" → matches `sr_Latn`.
    expect(resolveLocale("sr-Latn-RS", AVAILABLE)).toBe("sr_Latn");
  });

  it("handles a numeric (UN M49) region subtag", () => {
    // "es-419" → "es-419" (miss) → "es" → matches `es`. A letters-only regex would choke here.
    expect(resolveLocale("es-419", AVAILABLE)).toBe("es");
  });

  it("returns the base language when only it is shipped", () => {
    expect(resolveLocale("fr-CA", AVAILABLE)).toBe("fr");
  });

  it("falls back to English for an unknown language", () => {
    expect(resolveLocale("ja", AVAILABLE)).toBe("en");
    expect(resolveLocale("xx-YY", AVAILABLE)).toBe("en");
  });
});

describe("AVAILABLE_LOCALES", () => {
  it("lists every translation file, whether it is loaded or not", () => {
    const shipped = readdirSync("src/translations").map((file) =>
      file.replace(".json", ""),
    );

    expect(AVAILABLE_LOCALES).toEqual(shipped.sort());
    expect(i18n.global.availableLocales).toEqual(["en"]);
  });
});

describe("getStartLocale", () => {
  beforeEach(() => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("de-AT");
  });

  afterEach(() => {
    localStorage.removeItem("frontend.settings.language");
    vi.restoreAllMocks();
  });

  it("follows the language of the browser", () => {
    expect(getStartLocale()).toBe("de");
  });

  it("puts a language saved in the browser first", () => {
    localStorage.setItem("frontend.settings.language", "nl");
    expect(getStartLocale()).toBe("nl");
  });

  it("follows the browser when the saved language is automatic", () => {
    localStorage.setItem("frontend.settings.language", "auto");
    expect(getStartLocale()).toBe("de");
  });
});

describe("switchLocale", () => {
  beforeEach(async () => {
    await switchLocale("en");
  });

  afterEach(async () => {
    await switchLocale("en");
    vi.restoreAllMocks();
  });

  it("loads the language before it shows it", async () => {
    expect(i18n.global.te("actions", "nl")).toBe(false);

    const switched = switchLocale("nl");
    expect(i18n.global.locale.value).toBe("en");
    await switched;

    expect(i18n.global.locale.value).toBe("nl");
    expect(i18n.global.te("actions", "nl")).toBe(true);
  });

  it("shows the language asked for last when an earlier one arrives late", async () => {
    const late = switchLocale("es");
    await switchLocale("nl");
    expect(i18n.global.locale.value).toBe("nl");

    slowDownload.resolve();
    await late;

    expect(i18n.global.availableLocales).toContain("es");
    expect(i18n.global.locale.value).toBe("nl");
  });

  it("keeps the current language when the other one cannot be loaded", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await switchLocale("nl");

    await switchLocale("fr");

    expect(i18n.global.locale.value).toBe("nl");
    expect(logged).toHaveBeenCalledOnce();
  });
});

describe("pluralized settings messages", () => {
  let originalLocale: string;

  beforeEach(() => {
    originalLocale = i18n.global.locale.value;
    i18n.global.locale.value = "en";
  });

  afterEach(() => {
    i18n.global.locale.value = originalLocale;
  });

  it("interpolates the provider total in the en locale", () => {
    expect(
      i18n.global.t("settings.providers_total", 1, {
        named: { count: 1 },
      }),
    ).toBe("1 total");
    expect(
      i18n.global.t("settings.providers_total", 2, {
        named: { count: 2 },
      }),
    ).toBe("2 total");
  });

  it("pluralizes player totals in the en locale", () => {
    expect(
      i18n.global.t("settings.players_total", 1, {
        named: { count: 1 },
      }),
    ).toBe("1 total player");
    expect(
      i18n.global.t("settings.players_total", 2, {
        named: { count: 2 },
      }),
    ).toBe("2 total players");
  });

  // The genre table's selection count carries two numbers, so the plural form
  // is chosen by the selected count rather than by a single `count` argument.
  it("pluralizes the genre table selection on the selected count", () => {
    expect(
      i18n.global.t("settings.genre_table_rows_selected", 1, {
        named: { selected: 1, total: 57 },
      }),
    ).toBe("1 of 57 row selected.");
    expect(
      i18n.global.t("settings.genre_table_rows_selected", 3, {
        named: { selected: 3, total: 57 },
      }),
    ).toBe("3 of 57 rows selected.");
    // A single row out of a single row: still singular, so the form cannot be
    // coming from the total.
    expect(
      i18n.global.t("settings.genre_table_rows_selected", 1, {
        named: { selected: 1, total: 1 },
      }),
    ).toBe("1 of 1 row selected.");
  });
});

describe("one|few|other plural forms", () => {
  let originalLocale: string;

  beforeEach(() => {
    originalLocale = i18n.global.locale.value;
  });

  afterEach(() => {
    i18n.global.locale.value = originalLocale;
  });

  const nTracks = (n: number) =>
    i18n.global.t("n_tracks", n, { named: { count: n } });

  it("picks the Slovak form for 1, few and many", async () => {
    await switchLocale("sk_SK");
    expect(nTracks(1)).toBe("1 skladba");
    expect(nTracks(3)).toBe("3 skladby");
    expect(nTracks(5)).toBe("5 skladieb");
    expect(
      i18n.global.t("settings.players_total", 0, { named: { count: 0 } }),
    ).toBe("Celkom 0 prehrávačov");
  });

  it("picks the Serbian form for 1, few and many", async () => {
    await switchLocale("sr_Latn");
    expect(nTracks(1)).toBe("1 numera");
    expect(nTracks(3)).toBe("3 numere");
    expect(nTracks(5)).toBe("5 numera");
    expect(
      i18n.global.t("artist_view_tracks", 21, { named: { count: 21 } }),
    ).toBe("Prikaži 21 numeru");
    expect(nTracks(22)).toBe("22 numere");
    expect(nTracks(12)).toBe("12 numera");
  });
});

describe("locale presentation", () => {
  it("canonicalizes underscore, script, and region subtags", () => {
    expect(canonicalizeLocale("pt_BR")).toBe("pt-BR");
    expect(canonicalizeLocale("sr_Latn_RS")).toBe("sr-Latn-RS");
    expect(canonicalizeLocale("es_419")).toBe("es-419");
  });

  it("uses friendly localized names with script and region distinctions", () => {
    const englishNames = new Intl.DisplayNames(["en"], {
      type: "language",
      fallback: "code",
      languageDisplay: "dialect",
    });
    const germanNames = new Intl.DisplayNames(["de"], {
      type: "language",
      fallback: "code",
      languageDisplay: "dialect",
    });

    expect(getLocaleDisplayName("pt_BR", "en")).toBe(englishNames.of("pt-BR"));
    expect(getLocaleDisplayName("sr_Latn", "en")).toBe(
      englishNames.of("sr-Latn"),
    );
    expect(getLocaleDisplayName("en_AU", "de")).toBe(germanNames.of("en-AU"));
  });

  it("falls back safely to the normalized code", () => {
    expect(getLocaleDisplayName("invalid_locale!", "en")).toBe(
      "invalid-locale!",
    );
  });
});
