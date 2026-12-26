import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DSPParametricEQ from "@/components/dsp/DSPParametricEQ.vue";
import { Select } from "@/components/ui/select";
import { layoutSpeakers } from "@/helpers/dspChannels";
import {
  AudioChannel,
  DSPFilterType,
  ParametricEQBandType,
  type ParametricEQBand,
  type ParametricEQFilter,
} from "@/plugins/api/interfaces";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

const { ALL, FL, FR, FC, LFE, SL, SR, BL, BR, UNKNOWN } = AudioChannel;
const { PEAK, HIGH_PASS, LOW_PASS, LOW_SHELF, HIGH_SHELF } =
  ParametricEQBandType;

// the graph's size in the test
const GRAPH_WIDTH = 200;
const GRAPH_HEIGHT = 100;

let exported: Blob | undefined;
let strokes: { lineWidth: number; ys: number[] }[];

beforeEach(() => {
  toastError.mockClear();
  exported = undefined;
  strokes = [];
  // the graph draws through the Web Audio API, which happy-dom lacks; a high pass halves the
  // level at every frequency and any other band leaves it alone
  vi.stubGlobal(
    "AudioContext",
    class {
      createBiquadFilter() {
        return {
          type: "",
          frequency: { value: 0 },
          Q: { value: 0 },
          gain: { value: 0 },
          getFrequencyResponse(_: Float32Array, magnitude: Float32Array) {
            magnitude.fill(this.type === "highpass" ? 0.5 : 1);
          },
        };
      }
    },
  );
  // read a file at once instead of on a timer
  vi.stubGlobal(
    "FileReader",
    class {
      onload: ((event: { target: { result: string } }) => void) | null = null;
      readAsText(file: { content: string }) {
        this.onload?.({ target: { result: file.content } });
      }
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => recordingContext() as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
    GRAPH_WIDTH,
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
    GRAPH_HEIGHT,
  );
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
    exported = blob as Blob;
    return "blob:eq";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("DSPParametricEQ Equalizer APO import", () => {
  it("gives each speaker a line names a copy of its bands", async () => {
    const peq = emptyEQ();
    const wrapper = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(
      wrapper,
      [
        "Channel: L R",
        "Filter 1: ON PK Fc 100.0 Hz Gain -3.00 dB Q 1.000",
        "Channel: RL RR",
        "Filter 1: OFF LS Fc 200.0 Hz Gain 2.50 dB Q 0.700",
        "Channel: RC",
        "Filter 1: ON PK Fc 300.0 Hz Gain -3.00 dB Q 1.000",
        "Channel: C",
        "Preamp: -2.00 dB",
        "Filter 1: ON HS Fc 4000.0 Hz Gain -1.50 dB Q 2.000",
      ].join("\n"),
    );

    expect(peq.bands).toEqual([
      band(FL, 100, PEAK, { gain: -3, q: 1 }),
      band(FR, 100, PEAK, { gain: -3, q: 1 }),
      band(SL, 200, LOW_SHELF, { gain: 2.5, q: 0.7, enabled: false }),
      band(SR, 200, LOW_SHELF, { gain: 2.5, q: 0.7, enabled: false }),
      band(FC, 4000, HIGH_SHELF, { gain: -1.5, q: 2 }),
    ]);
    expect(peq.preamp).toBe(0);
    expect(peq.per_channel_preamp).toEqual({
      [FL]: 0,
      [FR]: 0,
      [SL]: 0,
      [SR]: 0,
      [FC]: -2,
    });
  });

  it("reads a line that names every speaker as all of them", async () => {
    const peq = emptyEQ();
    const wrapper = mountEQ(peq, layoutSpeakers("stereo"));

    await importFile(
      wrapper,
      "Channel: L R\nFilter 1: ON PK Fc 100.0 Hz Gain -3.00 dB Q 1.000",
    );

    expect(peq.bands).toEqual([band(ALL, 100, PEAK, { gain: -3, q: 1 })]);
  });

  it.each([
    ["7.1", [BL, BR, SL, SR]],
    ["5.1", [SL, SR]],
  ] as const)(
    "counts channel numbers in the order of a %s player",
    async (layout, expected) => {
      const peq = emptyEQ();
      const wrapper = mountEQ(peq, layoutSpeakers(layout));

      await importFile(
        wrapper,
        [
          "Channel: 5 6",
          "Filter 1: ON PK Fc 100.0 Hz Gain -3.00 dB Q 1.000",
          "Channel: 7 8",
          "Filter 1: ON PK Fc 700.0 Hz Gain -3.00 dB Q 1.000",
        ].join("\n"),
      );

      expect(peq.bands.map((item) => item.channel)).toEqual(expected);
    },
  );

  it("turns a bandwidth in octaves into the Q of each speaker it names", async () => {
    const peq = emptyEQ();
    const wrapper = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(
      wrapper,
      [
        "Channel: C",
        "Filter 1: ON PK Fc 100 Hz Gain -2 dB BW Oct 1",
        "Channel: L R",
        "Filter 1: ON PK Fc 200 Hz Gain -3 dB BW Oct 1",
      ].join("\n"),
    );

    expect(peq.bands).toEqual([
      band(FC, 100, PEAK, { gain: -2, q: Math.SQRT2 }),
      band(FL, 200, PEAK, { gain: -3, q: Math.SQRT2 }),
      band(FR, 200, PEAK, { gain: -3, q: Math.SQRT2 }),
    ]);
  });

  it.each([
    ["sets the global preamp to an explicit 0 dB", "Preamp: 0.00 dB", 0],
    ["leaves the global preamp without a preamp line", "Channel: all", -6],
  ])("%s", async (_, preampLine, expected) => {
    const peq = populatedEQ();
    const wrapper = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(
      wrapper,
      `${preampLine}\nFilter 1: ON PK Fc 100 Hz Gain -2 dB Q 1.25`,
    );

    expect(peq.preamp).toBe(expected);
  });

  it("moves an explicit 0 dB preamp to the selected speaker only", async () => {
    const peq = populatedEQ();
    const wrapper = mountEQ(peq, layoutSpeakers("5.1"));
    await editedChannelSelect(wrapper).vm.$emit("update:modelValue", FR);

    await importFile(
      wrapper,
      "Preamp: 0.00 dB\nFilter 1: ON PK Fc 100 Hz Gain -2 dB Q 1.25",
    );

    expect(peq.preamp).toBe(-6);
    expect(peq.per_channel_preamp).toEqual({ [FR]: 0 });
  });

  it.each([
    ["5.1", "L R C SUB SL SR"],
    ["7.1", "L R C SUB SL SR RL RR"],
  ] as const)(
    "puts a high pass on each speaker of a %s line that names them all",
    async (layout, names) => {
      const peq = emptyEQ();
      const wrapper = mountEQ(peq, layoutSpeakers(layout));

      await importFile(wrapper, `Channel: ${names}\n${PASS_AND_PEAK}`);

      expect(peq.bands).toEqual([
        ...layoutSpeakers(layout).map((item) =>
          band(item, 80, HIGH_PASS, { gain: 0, q: 0.707 }),
        ),
        band(ALL, 1000, PEAK, { gain: -3, q: 1 }),
      ]);
    },
  );

  it.each([
    ["5.1", "Channel: all\n"],
    ["5.1", ""],
    ["stereo", "Channel: L R\n"],
  ] as const)(
    "keeps a high pass on all speakers of a %s player for %j",
    async (layout, channelLine) => {
      const peq = emptyEQ();
      const wrapper = mountEQ(peq, layoutSpeakers(layout));

      await importFile(wrapper, `${channelLine}${PASS_AND_PEAK}`);

      expect(peq.bands).toEqual([
        band(ALL, 80, HIGH_PASS, { gain: 0, q: 0.707 }),
        band(ALL, 1000, PEAK, { gain: -3, q: 1 }),
      ]);
    },
  );

  it("puts a high pass of a line naming every speaker once on the selected speaker", async () => {
    const peq = populatedEQ();
    const wrapper = mountEQ(peq, layoutSpeakers("5.1"));
    await editedChannelSelect(wrapper).vm.$emit("update:modelValue", FC);

    await importFile(wrapper, `Channel: L R C SUB SL SR\n${PASS_AND_PEAK}`);

    expect(peq.bands).toEqual([
      ...populatedEQ().bands,
      band(FC, 80, HIGH_PASS, { gain: 0, q: 0.707 }),
      band(FC, 1000, PEAK, { gain: -3, q: 1 }),
    ]);
  });

  it("gets an all-speaker high pass back off the subwoofer from its own export", async () => {
    const source = {
      ...emptyEQ(),
      bands: [band(ALL, 80, HIGH_PASS, { gain: 0, q: 0.707 })],
    };
    await exportFile(mountEQ(source, layoutSpeakers("5.1")));
    const peq = emptyEQ();
    const target = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(target, await exported!.text());

    expect(peq.bands).toEqual(
      [FL, FR, FC, SL, SR].map((item) =>
        band(item, 80, HIGH_PASS, { gain: 0, q: 0.707 }),
      ),
    );
  });

  it("clears the old bands of a speaker its own export names without filters", async () => {
    const source = {
      ...emptyEQ(),
      preamp: -2,
      bands: [band(ALL, 80, HIGH_PASS, { gain: 0, q: 0.707 })],
    };
    await exportFile(mountEQ(source, layoutSpeakers("5.1")));
    const peq = {
      ...emptyEQ(),
      bands: [band(LFE, 50), band(FC, 300)],
      per_channel_preamp: { [LFE]: -4 },
    };
    const target = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(target, await exported!.text());

    expect(peq.bands).toEqual(
      [FL, FR, FC, SL, SR].map((item) =>
        band(item, 80, HIGH_PASS, { gain: 0, q: 0.707 }),
      ),
    );
    expect(peq.preamp).toBe(-2);
    expect(peq.per_channel_preamp).toEqual({
      [FL]: 0,
      [FR]: 0,
      [FC]: 0,
      [LFE]: 0,
      [SL]: 0,
      [SR]: 0,
    });
  });

  it("keeps the bands of a speaker the file does not name", async () => {
    const peq = populatedEQ();
    const wrapper = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(
      wrapper,
      "Channel: L\nFilter 1: ON PK Fc 100 Hz Gain -2 dB Q 1.25",
    );

    expect(peq.bands).toEqual([
      ...populatedEQ().bands,
      band(FL, 100, PEAK, { gain: -2, q: 1.25 }),
    ]);
  });

  it("reads LFE as the subwoofer and keeps the other speakers", async () => {
    const peq = populatedEQ();
    const wrapper = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(
      wrapper,
      "Channel: LFE\nFilter 1: ON PK Fc 100 Hz Gain -2 dB Q 1.25",
    );

    expect(peq.bands).toEqual([
      ...populatedEQ().bands,
      band(LFE, 100, PEAK, { gain: -2, q: 1.25 }),
    ]);
    expect(peq.preamp).toBe(-6);
    expect(peq.per_channel_preamp).toEqual({ [FR]: -3, [LFE]: 0 });
  });

  it.each([
    "Channel: RC\nFilter 1: ON PK Fc 100 Hz Gain -2 dB Q 1.25",
    "# only a comment",
  ])(
    "says so and leaves the equalizer as it is after a file it cannot play: %j",
    async (file) => {
      const peq = populatedEQ();
      const wrapper = mountEQ(peq, layoutSpeakers("5.1"));

      await importFile(wrapper, file);

      expect(toastError).toHaveBeenCalledExactlyOnceWith(
        "This file has no equalizer bands or preamp to import",
      );
      expect(peq).toEqual(populatedEQ());
    },
  );

  it("gets the same bands and trims back from its own export", async () => {
    const bands = [
      band(FC, 100, PEAK, { gain: -3, q: 1.5 }),
      band(LFE, 60, LOW_PASS, { gain: 0, q: 0.707 }),
      band(SL, 200, LOW_SHELF, { gain: 2.5, q: 0.7, enabled: false }),
      band(BL, 300, HIGH_SHELF, { gain: -4.25, q: 2 }),
      band(BR, 4000, PEAK, { gain: 1, q: 3.333 }),
    ];
    const source = {
      ...emptyEQ(),
      preamp: -4.5,
      bands,
      per_channel_preamp: { [FC]: -2, [SL]: 1.5 },
    };
    await exportFile(mountEQ(source, layoutSpeakers("7.1")));
    const peq = emptyEQ();
    const target = mountEQ(peq, layoutSpeakers("7.1"));

    await importFile(target, await exported!.text());

    expect(sortBands(peq.bands)).toEqual(sortBands(bands));
    expect(peq.preamp).toBe(-4.5);
    expect(peq.per_channel_preamp).toEqual({
      [FL]: 0,
      [FR]: 0,
      [FC]: -2,
      [LFE]: 0,
      [SL]: 1.5,
      [SR]: 0,
      [BL]: 0,
      [BR]: 0,
    });
  });

  it("keeps a rear speaker the 5.1 player lacks out of its surround pair", async () => {
    const source = {
      ...emptyEQ(),
      bands: [
        band(SL, 123, PEAK, { gain: -1, q: 1 }),
        band(BL, 456, PEAK, { gain: -4, q: 1 }),
      ],
      per_channel_preamp: { [SL]: -1, [BL]: -4 },
    };
    await exportFile(mountEQ(source, layoutSpeakers("5.1")));
    const peq = emptyEQ();
    const target = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(target, await exported!.text());

    expect(peq.bands).toEqual([band(SL, 123, PEAK, { gain: -1, q: 1 })]);
    expect(peq.per_channel_preamp[SL]).toBe(-1);
  });

  it("gives a 5.1 player only the surround pair of a 7.1 export", async () => {
    const source = {
      ...emptyEQ(),
      bands: [
        band(ALL, 1000),
        band(SL, 123, PEAK, { gain: -1, q: 1 }),
        band(BL, 456, PEAK, { gain: -4, q: 1 }),
      ],
      per_channel_preamp: { [SL]: -1, [BL]: -4 },
    };
    await exportFile(mountEQ(source, layoutSpeakers("7.1")));
    const peq = emptyEQ();
    const target = mountEQ(peq, layoutSpeakers("5.1"));

    await importFile(target, await exported!.text());

    expect(peq.bands.filter((item) => [SL, SR].includes(item.channel))).toEqual(
      [band(SL, 1000), band(SL, 123, PEAK, { gain: -1, q: 1 }), band(SR, 1000)],
    );
    expect(peq.per_channel_preamp[SL]).toBe(-1);
    expect(peq.per_channel_preamp[SR]).toBe(0);
  });
});

describe("DSPParametricEQ Equalizer APO export", () => {
  it.each([
    ["stereo", [FC], ["Channel: L", "Channel: R"]],
    [
      "5.1",
      [FC, BL],
      [
        "Channel: L",
        "Channel: R",
        "Channel: C",
        "Channel: SUB",
        "Channel: SL",
        "Channel: SR",
      ],
    ],
  ] as const)(
    "writes each speaker of a %s player once, and only those",
    async (layout, stored, expected) => {
      const wrapper = mountEQ(
        {
          ...emptyEQ(),
          bands: [band(ALL, 1000), ...stored.map((item) => band(item, 100))],
        },
        layoutSpeakers(layout),
      );

      await exportFile(wrapper);

      expect(channelLines(await exported!.text())).toEqual(expected);
    },
  );

  it("writes the speakers of a 5.1 player to keep an all-channel high pass off the subwoofer", async () => {
    const wrapper = mountEQ(
      { ...emptyEQ(), bands: [band(ALL, 80, HIGH_PASS), band(ALL, 1000)] },
      layoutSpeakers("5.1"),
    );

    await exportFile(wrapper);

    const content = await exported!.text();
    expect(channelLines(content)).toEqual([
      "Channel: L",
      "Channel: R",
      "Channel: C",
      "Channel: SUB",
      "Channel: SL",
      "Channel: SR",
    ]);
    const subwoofer = content.split("Channel: SUB")[1].split("Channel:")[0];
    expect(subwoofer).not.toContain("HP Fc 80.0 Hz");
    expect(subwoofer).toContain("PK Fc 1000.0 Hz");
    expect(content.split("Channel: L\n")[1]).toContain("HP Fc 80.0 Hz");
  });

  it("writes no speakers for all-channel bands that play on the subwoofer", async () => {
    const wrapper = mountEQ(
      { ...emptyEQ(), bands: [band(ALL, 1000), band(ALL, 80, LOW_SHELF)] },
      layoutSpeakers("5.1"),
    );

    await exportFile(wrapper);

    expect(channelLines(await exported!.text())).toEqual([]);
  });

  it("writes the all-channel bands of a stereo player without speakers", async () => {
    const wrapper = mountEQ(
      {
        ...emptyEQ(),
        preamp: -4.5,
        bands: [band(ALL, 80, HIGH_PASS, { q: 0.707 }), band(ALL, 1000)],
      },
      layoutSpeakers("stereo"),
    );

    await exportFile(wrapper);

    expect(await exported!.text()).toBe(
      [
        "Preamp: -4.50 dB",
        "Filter 1: ON HP Fc 80.0 Hz Gain -3.00 dB Q 0.707",
        "Filter 2: ON PK Fc 1000.0 Hz Gain -3.00 dB Q 1.000",
        "",
      ].join("\n"),
    );
  });

  it("leaves an all-channel high pass out of the subwoofer section", async () => {
    const wrapper = mountEQ(
      {
        ...emptyEQ(),
        bands: [band(ALL, 80, HIGH_PASS), band(FC, 200)],
      },
      layoutSpeakers("5.1"),
    );

    await exportFile(wrapper);

    const content = await exported!.text();
    const subwoofer = content.split("Channel: SUB")[1].split("Channel:")[0];
    expect(subwoofer).not.toContain("Filter");
    expect(content.split("Channel: L\n")[1]).toContain("HP Fc 80.0 Hz");
  });
});

describe("DSPParametricEQ graph", () => {
  const unchanged = gainY(0);
  const halved = gainY(20 * Math.log10(0.5));

  it("leaves an all-channel high pass out of the subwoofer's curve", async () => {
    mountEQ(
      { ...emptyEQ(), bands: [band(ALL, 80, HIGH_PASS), band(FC, 200)] },
      layoutSpeakers("5.1"),
    );
    await flushPromises();

    // one curve per speaker: FL FR FC LFE SL SR
    expect(totalCurves()).toEqual([
      halved,
      halved,
      halved,
      unchanged,
      halved,
      halved,
    ]);
  });

  it("draws a curve per speaker for an all-channel high pass alone", async () => {
    mountEQ(
      { ...emptyEQ(), bands: [band(ALL, 80, HIGH_PASS)] },
      layoutSpeakers("5.1"),
    );
    await flushPromises();

    expect(totalCurves()).toEqual([
      halved,
      halved,
      halved,
      unchanged,
      halved,
      halved,
    ]);
  });

  it("draws one curve for all-channel bands that play on the subwoofer", async () => {
    mountEQ({ ...emptyEQ(), bands: [band(ALL, 200)] }, layoutSpeakers("5.1"));
    await flushPromises();

    expect(totalCurves()).toEqual([unchanged]);
  });

  it.each([
    [LFE, ALL, unchanged],
    [SL, ALL, halved],
    [LFE, LFE, halved],
  ] as const)(
    "draws the %s curve with a high pass on %s",
    async (speaker, passChannel, expected) => {
      const wrapper = mountEQ(
        {
          ...emptyEQ(),
          bands: [band(passChannel, 80, HIGH_PASS), band(FC, 200)],
        },
        layoutSpeakers("5.1"),
      );
      await flushPromises();
      strokes = [];

      await editedChannelSelect(wrapper).vm.$emit("update:modelValue", speaker);

      expect(totalCurves()).toEqual([expected]);
    },
  );
});

describe("DSPParametricEQ band controls", () => {
  it.each([
    ["an all-channel high pass on 5.1", band(ALL, 80, HIGH_PASS), "5.1", true],
    ["an all-channel low pass on 7.1", band(ALL, 80, LOW_PASS), "7.1", true],
    ["an all-channel peak", band(ALL, 80), "5.1", false],
    ["a high pass on the subwoofer", band(LFE, 80, HIGH_PASS), "5.1", false],
    [
      "an all-channel high pass on stereo",
      band(ALL, 80, HIGH_PASS),
      "stereo",
      false,
    ],
  ] as const)(
    "says what all leaves alone with %s",
    async (_, selected, layout, shown) => {
      const wrapper = mountEQ(
        { ...emptyEQ(), bands: [selected] },
        layoutSpeakers(layout),
      );

      await selectBand(wrapper, 0);

      expect(wrapper.find("#eq-band-lfe-help").exists()).toBe(shown);
    },
  );

  it("offers an unknown speaker only as the label of a band stored on it", async () => {
    const wrapper = mountEQ(
      { ...emptyEQ(), bands: [band(UNKNOWN, 100)] },
      layoutSpeakers("5.1"),
      selectOptionStubs(),
    );

    await selectBand(wrapper, 0);

    const [edited, , bandChannel] = wrapper.findAllComponents(Select);
    expect(options(edited)).not.toContainEqual(
      expect.objectContaining({ value: UNKNOWN }),
    );
    expect(options(bandChannel)).toContainEqual({
      value: UNKNOWN,
      disabled: true,
    });
    expect(options(bandChannel)).toContainEqual({ value: SL, disabled: false });
  });
});

// a high pass and a peak band, the lines after a `Channel:` line
const PASS_AND_PEAK = [
  "Filter 1: ON HP Fc 80 Hz Gain 0 dB Q 0.707",
  "Filter 2: ON PK Fc 1000 Hz Gain -3 dB Q 1",
].join("\n");

function emptyEQ(): ParametricEQFilter {
  return {
    type: DSPFilterType.PARAMETRIC_EQ,
    enabled: true,
    preamp: 0,
    per_channel_preamp: {},
    bands: [],
  };
}

function populatedEQ(): ParametricEQFilter {
  return {
    ...emptyEQ(),
    preamp: -6,
    bands: [band(FR, 250, PEAK, { gain: 4, q: 2 })],
    per_channel_preamp: { [FR]: -3 },
  };
}

function band(
  channel: AudioChannel,
  frequency: number,
  type: ParametricEQBandType = PEAK,
  overrides: Partial<ParametricEQBand> = {},
): ParametricEQBand {
  return {
    channel,
    frequency,
    type,
    gain: -3,
    q: 1,
    enabled: true,
    ...overrides,
  };
}

function mountEQ(
  peq: ParametricEQFilter,
  speakers: AudioChannel[],
  stubs: Record<string, object> = {},
) {
  return mount(DSPParametricEQ, {
    props: { modelValue: peq, speakers },
    global: { stubs: { DSPSlider: true, DSPHelp: true, ...stubs } },
  });
}

function selectOptionStubs() {
  return {
    // the options render in a portal once the select opens
    SelectContent: { template: "<div><slot /></div>" },
    SelectItem: {
      props: ["value", "disabled"],
      template:
        '<div class="option" :data-value="value" :data-disabled="String(!!disabled)"><slot /></div>',
    },
  };
}

function options(select: { findAll: ReturnType<typeof mountEQ>["findAll"] }) {
  return select.findAll(".option").map((option) => ({
    value: option.attributes("data-value"),
    disabled: option.attributes("data-disabled") === "true",
  }));
}

async function importFile(
  wrapper: ReturnType<typeof mountEQ>,
  content: string,
): Promise<void> {
  const input = wrapper.get<HTMLInputElement>('input[type="file"]');
  Object.defineProperty(input.element, "files", {
    value: [{ content }],
  });
  await input.trigger("change");
  await flushPromises();
}

async function exportFile(wrapper: ReturnType<typeof mountEQ>): Promise<void> {
  const button = wrapper
    .findAll("button")
    .find((item) => item.text().includes("Export APO"));
  await button!.trigger("click");
}

async function selectBand(
  wrapper: ReturnType<typeof mountEQ>,
  index: number,
): Promise<void> {
  const button = wrapper
    .findAll("button")
    .find((item) => item.text().startsWith(`Band ${index + 1}`));
  await button!.trigger("click");
}

function editedChannelSelect(wrapper: ReturnType<typeof mountEQ>) {
  return wrapper.findAllComponents(Select)[0];
}

function sortBands(bands: ParametricEQBand[]): ParametricEQBand[] {
  return [...bands].sort((a, b) =>
    `${a.channel} ${a.frequency}`.localeCompare(`${b.channel} ${b.frequency}`),
  );
}

function channelLines(content: string): string[] {
  return content.split("\n").filter((line) => line.startsWith("Channel:"));
}

// A 2D context that keeps the points of each stroke, so the drawn curves can be read back.
function recordingContext() {
  let ys: number[] = [];
  const context = {
    canvas: { width: GRAPH_WIDTH * 2, height: GRAPH_HEIGHT * 2 },
    lineWidth: 1,
    beginPath: () => (ys = []),
    moveTo: (_: number, y: number) => ys.push(y),
    lineTo: (_: number, y: number) => ys.push(y),
    stroke: () => strokes.push({ lineWidth: context.lineWidth, ys }),
  };
  return new Proxy(context, {
    get: (target, key) =>
      key in target ? target[key as keyof typeof target] : () => undefined,
  });
}

// The level of each total curve of the last drawing; a total curve is drawn 3 wide and flat.
function totalCurves(): number[] {
  const drawings = strokes.filter((stroke) => stroke.lineWidth === 3);
  return drawings.map((stroke) => {
    expect(new Set(stroke.ys.map((y) => y.toFixed(3))).size).toBe(1);
    return Number(stroke.ys[0].toFixed(3));
  });
}

// where the graph draws a gain: 20 dB either way spans its height less 20 px of padding
function gainY(gain: number): number {
  return Number(
    (GRAPH_HEIGHT / 2 - (gain * (GRAPH_HEIGHT - 40)) / 40).toFixed(3),
  );
}
