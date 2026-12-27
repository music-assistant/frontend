import { describe, expect, it } from "vitest";
import { failureTitle } from "./audio_analysis_failures";

describe("failureTitle", () => {
  it("keeps a resolved name, slashes and all", () => {
    expect(failureTitle("AC/DC Live", "Rock/AC-DC/01.flac")).toBe("AC/DC Live");
  });

  it("takes the file name of an unresolved path", () => {
    const path = "The Quiet Hours/Cartography/01 - Paper Lanterns.flac";
    expect(failureTitle(path, path)).toBe("01 - Paper Lanterns.flac");
  });

  it("keeps an unresolved id without a slash", () => {
    expect(
      failureTitle("6rqhFgbbKwnb9MLmUQDhG6", "6rqhFgbbKwnb9MLmUQDhG6"),
    ).toBe("6rqhFgbbKwnb9MLmUQDhG6");
  });

  it("keeps an unresolved URL whole", () => {
    const url = "https://radio.example.org/live/";
    expect(failureTitle(url, url)).toBe(url);
  });
});
