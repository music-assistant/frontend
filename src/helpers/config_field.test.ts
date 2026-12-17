import {
  ConfigEntryType,
  type ConfigEntry,
  type ConfigValueType,
} from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import {
  configFieldKind,
  configFieldOptions,
  findOptionByPrefix,
  fixedChoiceReason,
  hasNoOtherChoice,
  isRequiredValueMissing,
  showsLabelText,
  type ConfigFieldKind,
} from "./config_field";

function entry(overrides: Partial<ConfigEntry>): ConfigEntry {
  return {
    key: "output_codec",
    type: ConfigEntryType.STRING,
    category: "generic",
    default_value: null,
    label: "Codec",
    required: false,
    options: [],
    value: null,
    ...overrides,
  };
}

const OPTIONS = [
  { title: "FLAC", value: "flac" },
  { title: "MP3", value: "mp3" },
];

// only FLAC can be picked
const ONE_ENABLED_OPTION = [
  { title: "FLAC", value: "flac" },
  {
    title: "MP3",
    value: "mp3",
    disabled: true,
    disabled_reason: "Not supported by this player.",
  },
];

const KINDS: [string, Partial<ConfigEntry>, ConfigFieldKind][] = [
  [
    "a ranged number",
    { type: ConfigEntryType.INTEGER, range: [0, 10] },
    "slider",
  ],
  ["options", { options: OPTIONS }, "select"],
  [
    "expanded options",
    { options: OPTIONS, expanded_options: true },
    "expanded_options",
  ],
  [
    "expanded multi options",
    { options: OPTIONS, expanded_options: true, multi_value: true },
    "select",
  ],
  ["a list of strings", { multi_value: true }, "string_list"],
  ["a multiline string", { format: "multiline" }, "text_area"],
  // a format only shapes a free string
  [
    "options with a multiline format",
    { options: OPTIONS, format: "multiline" },
    "select",
  ],
  [
    "a secret with a multiline format",
    { type: ConfigEntryType.SECURE_STRING, format: "multiline" },
    "secret",
  ],
  ["a string waiting on its action", { action: "authenticate" }, "action"],
];

const REQUIRED_VALUES: [ConfigFieldKind, ConfigValueType, boolean][] = [
  ["text", "", true],
  ["text", null, true],
  ["text_area", "", true],
  ["number", 0, false],
  ["select", null, true],
  ["string_list", [], false],
  ["boolean", null, false],
];

describe("configFieldKind", () => {
  it.each(KINDS)("shows %s as %s", (_name, overrides, kind) => {
    expect(configFieldKind(entry(overrides))).toBe(kind);
  });

  it("gives only the Home Assistant provider its control picker", () => {
    const controls = entry({ key: "power_controls", options: OPTIONS });

    expect(configFieldKind(controls, "hass")).toBe("hass_controls");
    expect(configFieldKind(controls, "snapcast")).toBe("select");
  });
});

describe("isRequiredValueMissing", () => {
  it.each(REQUIRED_VALUES)(
    "checks a required %s holding %j",
    (kind, value, missing) => {
      expect(isRequiredValueMissing({ required: true, value }, kind)).toBe(
        missing,
      );
    },
  );

  it("never flags an optional entry", () => {
    expect(isRequiredValueMissing({ required: false, value: "" }, "text")).toBe(
      false,
    );
  });
});

describe("showsLabelText", () => {
  it.each<ConfigFieldKind>([
    "hass_controls",
    "boolean",
    "slider",
    "secret",
    "pairing_code",
    "folder",
    "expanded_options",
    "select",
    "number",
    "string_list",
    "text_area",
    "text",
  ])("has the label of a %s written out", (kind) => {
    expect(showsLabelText(entry({}), kind)).toBe(true);
  });

  // an action has its label on the button, an icon picker inside the field
  it.each<ConfigFieldKind>([
    "divider",
    "label",
    "alert",
    "image",
    "action",
    "hass_control_picker",
    "icon",
  ])("has no label text on a %s", (kind) => {
    expect(showsLabelText(entry({}), kind)).toBe(false);
  });

  it("has none on a field without a label", () => {
    expect(showsLabelText(entry({ label: "" }), "text")).toBe(false);
  });
});

describe("configFieldOptions", () => {
  it("marks the default and lists a value the options do not hold", () => {
    const options = configFieldOptions(
      entry({ options: OPTIONS, default_value: "flac", value: "opus" }),
      "default",
    );

    expect(options.map((option) => option.title)).toEqual([
      "FLAC [default]",
      "MP3",
      "opus",
    ]);
  });

  it("does not mark the default of a read-only entry", () => {
    const options = configFieldOptions(
      entry({
        options: OPTIONS,
        default_value: "flac",
        value: "flac",
        read_only: true,
      }),
      "default",
    );

    expect(options.map((option) => option.title)).toEqual(["FLAC", "MP3"]);
  });

  it("does not mark the default of an entry with no other choice", () => {
    const options = configFieldOptions(
      entry({
        options: ONE_ENABLED_OPTION,
        default_value: "flac",
        value: "flac",
      }),
      "default",
    );

    expect(options.map((option) => option.title)).toEqual(["FLAC", "MP3"]);
  });
});

describe("hasNoOtherChoice", () => {
  it("holds for an entry holding its only enabled option", () => {
    expect(
      hasNoOtherChoice(entry({ options: ONE_ENABLED_OPTION, value: "flac" })),
    ).toBe(true);
  });

  it("takes the default for an unset value", () => {
    expect(
      hasNoOtherChoice(
        entry({ options: ONE_ENABLED_OPTION, default_value: "flac" }),
      ),
    ).toBe(true);
  });

  it("holds for a lone option", () => {
    expect(
      hasNoOtherChoice(entry({ options: [OPTIONS[0]], value: "flac" })),
    ).toBe(true);
  });

  it("leaves a value the options no longer allow open to a change", () => {
    expect(
      hasNoOtherChoice(entry({ options: ONE_ENABLED_OPTION, value: "mp3" })),
    ).toBe(false);
  });

  it("leaves an unset value without a default open to a change", () => {
    expect(hasNoOtherChoice(entry({ options: ONE_ENABLED_OPTION }))).toBe(
      false,
    );
  });

  it("does not hold with two enabled options", () => {
    expect(hasNoOtherChoice(entry({ options: OPTIONS, value: "flac" }))).toBe(
      false,
    );
  });

  it.each<[string, Partial<ConfigEntry>]>([
    ["a multi_value entry", { multi_value: true, value: ["flac"] }],
    ["an expanded_options entry", { expanded_options: true, value: "flac" }],
    ["a player control", { category: "player_controls", value: "flac" }],
  ])("does not hold for %s", (_name, overrides) => {
    expect(
      hasNoOtherChoice(entry({ options: ONE_ENABLED_OPTION, ...overrides })),
    ).toBe(false);
  });
});

describe("fixedChoiceReason", () => {
  const unavailable = (value: string, reason?: string) => ({
    title: value,
    value,
    disabled: true,
    disabled_reason: reason,
  });

  it("gives the reason all unavailable options share", () => {
    const options = [
      unavailable("wav", "Only FLAC."),
      { title: "FLAC", value: "flac" },
      unavailable("mp3", "Only FLAC."),
    ];

    expect(fixedChoiceReason(entry({ options, value: "flac" }))).toBe(
      "Only FLAC.",
    );
  });

  it.each<[string, ConfigEntry["options"]]>([
    [
      "different reasons",
      [
        unavailable("wav", "No WAV."),
        { title: "FLAC", value: "flac" },
        unavailable("mp3", "No MP3."),
      ],
    ],
    [
      "an option without a reason",
      [
        unavailable("wav", "No WAV."),
        { title: "FLAC", value: "flac" },
        unavailable("mp3"),
      ],
    ],
    ["a lone option", [{ title: "FLAC", value: "flac" }]],
  ])("gives no reason for %s", (_name, options) => {
    expect(fixedChoiceReason(entry({ options, value: "flac" }))).toBe(
      undefined,
    );
  });

  it("gives no reason for an entry that can still be changed", () => {
    expect(
      fixedChoiceReason(entry({ options: ONE_ENABLED_OPTION, value: "mp3" })),
    ).toBe(undefined);
  });
});

describe("findOptionByPrefix", () => {
  it("picks the first enabled option starting with what was typed", () => {
    const options = [
      { title: "Mono", value: "mono", disabled: true },
      { title: "Multi", value: "multi" },
      { title: "Stereo", value: "stereo" },
    ];

    expect(findOptionByPrefix(options, "m")?.value).toBe("multi");
    expect(findOptionByPrefix(options, "ST")?.value).toBe("stereo");
    expect(findOptionByPrefix(options, "x")).toBeUndefined();
  });
});
