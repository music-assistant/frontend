import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DSPParametricEQ from "@/components/dsp/DSPParametricEQ.vue";
import { layoutSpeakers } from "@/helpers/dspChannels";
import {
  AudioChannel,
  DSPFilterType,
  ParametricEQBandType,
  type ParametricEQBand,
  type ParametricEQFilter,
} from "@/plugins/api/interfaces";

const { ALL, FL, FR, FC, LFE, SL, SR, BL, BR } = AudioChannel;

let exported: Blob | undefined;

beforeEach(() => {
  exported = undefined;
  // the graph draws through the Web Audio API, which happy-dom lacks
  vi.stubGlobal(
    "AudioContext",
    class {
      createBiquadFilter() {
        return {
          frequency: { value: 0 },
          Q: { value: 0 },
          gain: { value: 0 },
          getFrequencyResponse: () => undefined,
        };
      }
    },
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
        "Filter 1: ON PK Fc 200.0 Hz Gain -3.00 dB Q 1.000",
        "Channel: RC",
        "Filter 1: ON PK Fc 300.0 Hz Gain -3.00 dB Q 1.000",
        "Channel: C",
        "Preamp: -2.00 dB",
        "Filter 1: ON PK Fc 400.0 Hz Gain -3.00 dB Q 1.000",
      ].join("\n"),
    );

    expect(bandsBySpeaker(peq.bands)).toEqual([
      `${FC} 400`,
      `${FL} 100`,
      `${FR} 100`,
      `${SL} 200`,
      `${SR} 200`,
    ]);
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

    expect(bandsBySpeaker(peq.bands)).toEqual([`${ALL} 100`]);
  });

  it("gets the same bands back from its own export", async () => {
    const bands = [
      band(FC, 100),
      band(LFE, 60, ParametricEQBandType.LOW_PASS),
      band(SL, 200),
      band(BL, 300),
      band(BR, 400),
    ];
    const wrapper = mountEQ(
      { ...emptyEQ(), bands, per_channel_preamp: { [FC]: -2 } },
      layoutSpeakers("7.1"),
    );
    await exportFile(wrapper);
    const peq = emptyEQ();
    const target = mountEQ(peq, layoutSpeakers("7.1"));

    await importFile(target, await exported!.text());

    expect(bandsBySpeaker(peq.bands)).toEqual(bandsBySpeaker(bands));
    expect(peq.per_channel_preamp[FC]).toBe(-2);
  });
});

describe("DSPParametricEQ Equalizer APO export", () => {
  it("writes each speaker's section once", async () => {
    const wrapper = mountEQ(
      { ...emptyEQ(), bands: [band(FC, 100), band(FC, 200)] },
      layoutSpeakers("stereo"),
    );

    await exportFile(wrapper);

    expect(channelLines(await exported!.text())).toEqual([
      "Channel: L",
      "Channel: R",
      "Channel: C",
    ]);
  });

  it("leaves an all-channel high pass out of the subwoofer section", async () => {
    const wrapper = mountEQ(
      {
        ...emptyEQ(),
        bands: [band(ALL, 80, ParametricEQBandType.HIGH_PASS), band(FC, 200)],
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

function emptyEQ(): ParametricEQFilter {
  return {
    type: DSPFilterType.PARAMETRIC_EQ,
    enabled: true,
    preamp: 0,
    per_channel_preamp: {},
    bands: [],
  };
}

function band(
  channel: AudioChannel,
  frequency: number,
  type = ParametricEQBandType.PEAK,
): ParametricEQBand {
  return { channel, frequency, type, gain: -3, q: 1, enabled: true };
}

function mountEQ(peq: ParametricEQFilter, speakers: AudioChannel[]) {
  return mount(DSPParametricEQ, {
    props: { modelValue: peq, speakers },
    global: { stubs: { DSPSlider: true, DSPHelp: true } },
  });
}

async function importFile(
  wrapper: ReturnType<typeof mountEQ>,
  content: string,
): Promise<void> {
  const input = wrapper.get<HTMLInputElement>('input[type="file"]');
  Object.defineProperty(input.element, "files", {
    value: [new File([content], "eq.txt", { type: "text/plain" })],
  });
  await input.trigger("change");
  await vi.waitFor(() => {
    if (!wrapper.props("modelValue").bands.length) throw new Error("no bands");
  });
  await flushPromises();
}

async function exportFile(wrapper: ReturnType<typeof mountEQ>): Promise<void> {
  const button = wrapper
    .findAll("button")
    .find((item) => item.text().includes("Export APO"));
  await button!.trigger("click");
}

function bandsBySpeaker(bands: ParametricEQBand[]): string[] {
  return bands.map((item) => `${item.channel} ${item.frequency}`).sort();
}

function channelLines(content: string): string[] {
  return content.split("\n").filter((line) => line.startsWith("Channel:"));
}
