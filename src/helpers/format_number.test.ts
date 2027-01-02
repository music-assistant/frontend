import { describe, expect, it, vi } from "vitest";
import { formatNumber } from "./format_number";

const locale = vi.hoisted(() => ({ value: "en" }));

vi.mock("@/plugins/i18n", () => ({
  canonicalizeLocale: (value: string) => value.replaceAll("_", "-"),
  i18n: { global: { locale } },
}));

describe("formatNumber", () => {
  it("groups thousands for the app's language", () => {
    locale.value = "nl";
    expect(formatNumber(17878)).toBe("17.878");
    locale.value = "en";
    expect(formatNumber(17878)).toBe("17,878");
  });

  it("accepts a locale written with an underscore", () => {
    locale.value = "de_DE";
    expect(formatNumber(2355)).toBe("2.355");
  });
});
