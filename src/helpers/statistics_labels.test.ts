import { describe, expect, it } from "vitest";
import { minutesLabel, playsLabel } from "./statistics_labels";

describe("playsLabel", () => {
  it("counts plays in the locale's grouping", () => {
    expect(playsLabel(1, "en-GB")).toBe("1 play");
    expect(playsLabel(1612, "en-GB")).toBe("1,612 plays");
  });
});

describe("minutesLabel", () => {
  it("rounds the listening time to whole minutes", () => {
    expect(minutesLabel(48_729, "en-GB")).toBe("812 min");
  });
});
