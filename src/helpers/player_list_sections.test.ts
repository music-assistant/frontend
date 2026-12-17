import { describe, expect, it } from "vitest";
import { getSectionHeaders } from "./player_list_sections";

type Section = "active" | "idle";

function headersOf(sections: [string, Section | undefined][]) {
  const sectionById = new Map(sections);
  return Object.fromEntries(
    getSectionHeaders(
      sections.map(([player_id]) => ({ player_id })),
      (playerId) => sectionById.get(playerId),
    ),
  );
}

describe("getSectionHeaders", () => {
  it("puts each header above the first player of its section", () => {
    expect(
      headersOf([
        ["office", "active"],
        ["attic", "active"],
        ["bedroom", "idle"],
        ["kitchen", "idle"],
      ]),
    ).toEqual({ office: "active", bedroom: "idle" });
  });

  it("leaves the players kept on top without a header", () => {
    expect(
      headersOf([
        ["living_room", undefined],
        ["this_device", undefined],
        ["office", "active"],
        ["kitchen", "idle"],
      ]),
    ).toEqual({ office: "active", kitchen: "idle" });
  });

  it("shows no headers when every other player is idle", () => {
    expect(
      headersOf([
        ["living_room", undefined],
        ["bedroom", "idle"],
        ["kitchen", "idle"],
      ]),
    ).toEqual({});
  });

  it("shows no headers when every other player is active", () => {
    expect(
      headersOf([
        ["office", "active"],
        ["attic", "active"],
      ]),
    ).toEqual({});
  });

  it("shows no headers for a list without sections", () => {
    expect(
      headersOf([
        ["bedroom", undefined],
        ["kitchen", undefined],
      ]),
    ).toEqual({});
  });
});
