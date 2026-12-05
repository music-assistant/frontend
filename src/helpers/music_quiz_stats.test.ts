import { i18n } from "@/plugins/i18n";
import { describe, expect, it } from "vitest";
import { formatAnswerSeconds } from "./music_quiz_stats";

describe("formatAnswerSeconds", () => {
  it("shows one decimal", () => {
    expect(formatAnswerSeconds(2.14)).toBe("2.1s");
  });

  // Saved languages can look like "en_GB", which Intl rejects.
  it("accepts a language saved with an underscore", () => {
    const saved = i18n.global.locale.value;
    i18n.global.locale.value = "en_GB";
    try {
      expect(formatAnswerSeconds(2.14)).toBe("2.1s");
    } finally {
      i18n.global.locale.value = saved;
    }
  });
});
