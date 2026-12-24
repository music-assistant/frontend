import { describe, expect, it } from "vitest";
import { playsLabel } from "./statistics_labels";

describe("playsLabel", () => {
  it.each([
    [1, "en-GB", "1 play"],
    [1612, "en-GB", "1,612 plays"],
    [1612, "de-DE", "1.612 plays"],
  ])("counts %i in the grouping of %s", (count, locale, label) => {
    expect(playsLabel(count, locale)).toBe(label);
  });
});
