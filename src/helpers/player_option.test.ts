import { PlayerOption, PlayerOptionType } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { formatPlayerOptionValue, playerOptionKind } from "./player_option";

function option(overrides: Partial<PlayerOption>): PlayerOption {
  return {
    key: "bass",
    name: "Bass",
    type: PlayerOptionType.INTEGER,
    translation_key: "bass",
    value: 0,
    read_only: false,
    min_value: null,
    max_value: null,
    step: null,
    options: null,
    ...overrides,
  };
}

describe("playerOptionKind", () => {
  it("offers a slider for a full range, even one starting at 0", () => {
    expect(
      playerOptionKind(option({ min_value: 0, max_value: 10, step: 1 })),
    ).toBe("slider");
  });

  it("falls back to a number field without a full range", () => {
    expect(playerOptionKind(option({ min_value: 0, max_value: 10 }))).toBe(
      "number",
    );
  });

  it("offers a select for an option list, whatever the type", () => {
    const entry = {
      key: "a",
      name: "A",
      type: PlayerOptionType.INTEGER,
      value: 1,
    };
    expect(playerOptionKind(option({ options: [entry] }))).toBe("select");
  });
});

describe("formatPlayerOptionValue", () => {
  it("shows a boolean as on or off", () => {
    const toggle = { type: PlayerOptionType.BOOLEAN };
    expect(formatPlayerOptionValue(option({ ...toggle, value: true }))).toBe(
      "On",
    );
    expect(formatPlayerOptionValue(option({ ...toggle, value: false }))).toBe(
      "Off",
    );
  });

  it("shows the name of the picked entry of an option list", () => {
    const options = [
      { key: "low", name: "Low", type: PlayerOptionType.STRING, value: "l" },
      { key: "high", name: "High", type: PlayerOptionType.STRING, value: "h" },
    ];
    expect(formatPlayerOptionValue(option({ options, value: "h" }))).toBe(
      "High",
    );
  });

  it("shows any other value as is", () => {
    expect(formatPlayerOptionValue(option({ value: 2.5 }))).toBe("2.5");
  });
});
