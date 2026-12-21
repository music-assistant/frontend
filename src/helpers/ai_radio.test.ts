import {
  coerceOptionValue,
  compileHost,
  decompileHost,
  optionValueToText,
  rowsToOptions,
  uniqueHostName,
} from "./ai_radio";
import type { HostDraft, ShowSegment } from "./ai_radio";
import type { AIRadioHost } from "@/plugins/api/interfaces";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
  canonicalizeLocale: (locale: string) => locale.replaceAll("_", "-"),
  i18n: {
    global: {
      locale: { value: "en" },
    },
  },
}));

const makeDraft = (overrides: Partial<HostDraft> = {}): HostDraft => ({
  id: "rick",
  name: "Rick",
  instructions: "Persona.",
  ttsEngine: "",
  language: "",
  options: {},
  segments: [],
  ...overrides,
});

const makeHost = (overrides: Partial<AIRadioHost> = {}): AIRadioHost => ({
  id: "rick",
  name: "Rick",
  instructions: "Persona.",
  tts_engine: "",
  language: "",
  options: {},
  section_ids: [],
  section_order: [],
  merge_section_id: "",
  ...overrides,
});

describe("uniqueHostName", () => {
  it("returns the name unchanged when nothing collides", () => {
    expect(uniqueHostName("Morning show", [])).toBe("Morning show");
    expect(uniqueHostName("Morning show", ["Party host"])).toBe("Morning show");
  });

  it("appends 2 on a single collision", () => {
    expect(uniqueHostName("Morning show", ["Morning show"])).toBe(
      "Morning show 2",
    );
  });

  it("keeps incrementing past several collisions", () => {
    expect(
      uniqueHostName("Morning show", [
        "Morning show",
        "Morning show 2",
        "Morning show 3",
      ]),
    ).toBe("Morning show 4");
  });

  it("treats collisions case-insensitively, matching how host ids are slugified", () => {
    expect(uniqueHostName("morning show", ["Morning Show"])).toBe(
      "morning show 2",
    );
  });

  it("collides on names that slugify alike, not just on case", () => {
    expect(uniqueHostName("Morning show", ["Morning-show"])).toBe(
      "Morning show 2",
    );
    expect(uniqueHostName("Morning show", ["morning_show"])).toBe(
      "Morning show 2",
    );
  });

  it("collides on names that differ only in surrounding whitespace", () => {
    expect(uniqueHostName("Morning show ", ["Morning show"])).not.toBe(
      "Morning show ",
    );
  });
});

describe("language field round-trip", () => {
  it("carries a draft's language through compileHost unchanged", () => {
    const { host } = compileHost(makeDraft({ language: "nl_NL" }));
    expect(host.language).toBe("nl_NL");
  });

  it("carries a host's language through decompileHost", () => {
    const draft = decompileHost(makeHost({ language: "fr" }), []);
    expect(draft.language).toBe("fr");
  });
});

describe("coerceOptionValue", () => {
  it("parses plain integers and decimals as numbers", () => {
    expect(coerceOptionValue("1.2")).toBe(1.2);
    expect(coerceOptionValue("42")).toBe(42);
    expect(coerceOptionValue("-3.5")).toBe(-3.5);
    expect(coerceOptionValue("0")).toBe(0);
    expect(coerceOptionValue("0.5")).toBe(0.5);
  });

  it("parses true/false as booleans", () => {
    expect(coerceOptionValue("true")).toBe(true);
    expect(coerceOptionValue("false")).toBe(false);
  });

  it("keeps an empty string a string", () => {
    expect(coerceOptionValue("")).toBe("");
  });

  it("keeps a leading-zero value a string, not an octal-looking number", () => {
    expect(coerceOptionValue("007")).toBe("007");
  });

  it("keeps a version-like value a string", () => {
    expect(coerceOptionValue("1.2.3")).toBe("1.2.3");
  });

  it("keeps arbitrary text a string", () => {
    expect(coerceOptionValue("en_US-lessac-medium")).toBe(
      "en_US-lessac-medium",
    );
  });
});

describe("optionValueToText", () => {
  it("round-trips strings, numbers and booleans back to their plain text form", () => {
    expect(optionValueToText("en_US-lessac-medium")).toBe(
      "en_US-lessac-medium",
    );
    expect(optionValueToText(1.2)).toBe("1.2");
    expect(optionValueToText(true)).toBe("true");
    expect(optionValueToText(false)).toBe("false");
  });
});

describe("rowsToOptions", () => {
  it("coerces each row's value and trims keys", () => {
    expect(
      rowsToOptions([
        { key: " voice ", value: "en_US-lessac-medium" },
        { key: "length_scale", value: "1.2" },
      ]),
    ).toEqual({
      voice: "en_US-lessac-medium",
      length_scale: 1.2,
    });
  });

  it("drops rows with an empty or whitespace-only key", () => {
    expect(
      rowsToOptions([
        { key: "", value: "ignored" },
        { key: "   ", value: "ignored" },
        { key: "voice", value: "en_US-lessac-medium" },
      ]),
    ).toEqual({ voice: "en_US-lessac-medium" });
  });

  it("lets a duplicate key's last row win", () => {
    expect(
      rowsToOptions([
        { key: "voice", value: "first" },
        { key: "voice", value: "second" },
      ]),
    ).toEqual({ voice: "second" });
  });
});

describe("options field round-trip", () => {
  it("carries a draft's options through compileHost unchanged", () => {
    const { host } = compileHost(
      makeDraft({
        options: { voice: "en_US-lessac-medium", length_scale: 1.2 },
      }),
    );
    expect(host.options).toEqual({
      voice: "en_US-lessac-medium",
      length_scale: 1.2,
    });
  });

  it("carries a host's options through decompileHost", () => {
    const draft = decompileHost(makeHost({ options: { speed: 0.9 } }), []);
    expect(draft.options).toEqual({ speed: 0.9 });
  });
});

describe("every_n_min round-trip", () => {
  const timedSegment = (n: number): ShowSegment => ({
    id: "news",
    name: "News",
    prompt: "Read the news.",
    webSearch: "disabled",
    allowPost: false,
    maxChars: 500,
    plays: { kind: "every_n_min", n },
  });
  const compileTimed = (n: number) =>
    compileHost(makeDraft({ segments: [timedSegment(n)] }));

  it.each([45, 120, 180])("keeps a gap of %i minutes", (n) => {
    const { host, sections } = compileTimed(n);
    expect(decompileHost(host, sections).segments[0].plays).toEqual({
      kind: "every_n_min",
      n,
    });
  });

  it("compiles to min_gap_minutes and leaves max_per_60min unused", () => {
    const { host } = compileTimed(120);
    const between = host.section_order.find((r) => r.when === "between_songs");
    expect(between?.flow[0]).toMatchObject({
      OPTIONAL: {
        chance: 1,
        guards: { min_gap_minutes: 120, max_per_60min: 0 },
      },
    });
  });

  it("reads a host saved with max_per_60min as every 60/max minutes", () => {
    const { host, sections } = compileTimed(120);
    const saved = makeHost({
      section_ids: host.section_ids,
      section_order: [
        {
          when: "between_songs",
          flow: [
            {
              OPTIONAL: {
                section: "rick_news",
                chance: 1,
                guards: { min_gap_songs: 0, max_per_60min: 2 },
              },
            },
          ],
        },
      ],
    });
    expect(decompileHost(saved, sections).segments[0].plays).toEqual({
      kind: "every_n_min",
      n: 30,
    });
  });
});

describe("preset tags round-trip", () => {
  it("keeps preset_id and preset_hash through decompileHost then compileHost", () => {
    const host = makeHost({ preset_id: "rick", preset_hash: "abc123" });
    const { host: compiled } = compileHost(decompileHost(host, []));
    expect(compiled.preset_id).toBe("rick");
    expect(compiled.preset_hash).toBe("abc123");
  });

  it("omits the preset keys for a draft without them", () => {
    const { host } = compileHost(makeDraft());
    expect(host).not.toHaveProperty("preset_id");
    expect(host).not.toHaveProperty("preset_hash");
  });
});
