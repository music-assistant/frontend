import { describe, expect, it } from "vitest";

import { starFill, starRatingLabel } from "./rating";

describe("starFill", () => {
  it("fills whole stars below the rating", () => {
    expect(starFill(2, 3.5)).toBe("full");
    expect(starFill(4, 3.5)).toBe("empty");
  });

  it("half-fills the star the rating reaches", () => {
    expect(starFill(3, 3.5)).toBe("half");
    expect(starFill(0, 0.5)).toBe("half");
  });

  it("reads an unrated item as all empty", () => {
    expect(starFill(0, undefined)).toBe("empty");
    expect(starFill(0, null)).toBe("empty");
  });
});

describe("starRatingLabel", () => {
  it("names the rating for assistive tech", () => {
    expect(starRatingLabel(4.5)).toBe("4.5 stars");
    expect(starRatingLabel(4)).toBe("4 stars");
  });

  it("names the absence of a rating", () => {
    expect(starRatingLabel(undefined)).toBe("No rating");
    expect(starRatingLabel(null)).toBe("No rating");
  });
});
