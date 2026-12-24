import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DSPConvolution from "@/components/dsp/DSPConvolution.vue";
import { Select } from "@/components/ui/select";
import { areDspFilterEqual } from "@/helpers/audioProcessing";
import { layoutSpeakers } from "@/helpers/dspChannels";
import {
  AudioChannel,
  DSPFilterType,
  type ConvolutionFilter,
  type DSPIRMetadata,
} from "@/plugins/api/interfaces";

const apiMock = vi.hoisted(() => ({
  getDSPIRs: vi.fn(),
  subscribe: vi.fn(() => () => undefined),
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
}));

vi.mock("vue-i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-i18n")>();
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
    }),
  };
});

const convolution = (
  perChannelIrs: ConvolutionFilter["per_channel_irs"] = {},
): ConvolutionFilter => ({
  type: DSPFilterType.CONVOLUTION,
  enabled: true,
  ir_id: "stereo-ir",
  gain: 0,
  per_channel_irs: perChannelIrs,
});

describe("DSPConvolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.getDSPIRs.mockResolvedValue([]);
  });

  it("offers an impulse response per speaker on a 5.1 player", () => {
    const wrapper = mountConvolution(convolution(), layoutSpeakers("5.1"));

    expect(speakerLabels(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.channels.front_center",
      "settings.multi_channel.channels.lfe",
      "settings.multi_channel.channels.side_left",
      "settings.multi_channel.channels.side_right",
    ]);
    expect(wrapper.text()).toContain("settings.dsp.convolution.stereo_stream");
    expect(wrapper.text()).toContain(
      "settings.dsp.convolution.stereo_stream_help",
    );
  });

  it("keeps a stored rear impulse response visible on a 5.1 player", () => {
    const wrapper = mountConvolution(
      convolution({ [AudioChannel.BL]: "rear-ir" }),
      layoutSpeakers("5.1"),
    );

    expect(speakerLabels(wrapper)).toContain(
      "settings.multi_channel.channels.back_left",
    );
  });

  it("shows only the one picker on a stereo player", () => {
    const wrapper = mountConvolution(
      convolution({ [AudioChannel.FC]: "centre-ir" }),
      layoutSpeakers("stereo"),
    );

    expect(wrapper.text()).toContain(
      "settings.dsp.convolution.impulse_response",
    );
    expect(wrapper.text()).not.toContain(
      "settings.dsp.convolution.speaker_responses",
    );
    expect(wrapper.findAllComponents(Select)).toHaveLength(1);
  });

  it("matches its preset again after a speaker's impulse response is cleared", async () => {
    const preset = convolution();
    const filter = convolution({ [AudioChannel.FC]: "centre-ir" });
    const wrapper = mountConvolution(filter, layoutSpeakers("5.1"));
    expect(areDspFilterEqual(filter, preset)).toBe(false);

    await speakerSelect(wrapper, AudioChannel.FC).vm.$emit(
      "update:modelValue",
      "__none__",
    );

    expect(filter.per_channel_irs).toEqual({});
    expect(areDspFilterEqual(filter, preset)).toBe(true);
  });

  it("offers a speaker only its own unavailable impulse response", () => {
    const wrapper = mountConvolution(
      convolution({ [AudioChannel.FC]: "centre-ir" }),
      layoutSpeakers("5.1"),
      {
        // the options render in a portal once the select opens
        SelectContent: { template: "<div><slot /></div>" },
        SelectItem: {
          props: ["value"],
          template: '<div class="option" :data-value="value"><slot /></div>',
        },
      },
    );

    const options = (channel: AudioChannel) =>
      speakerSelect(wrapper, channel)
        .findAll(".option")
        .map((option) => option.attributes("data-value"));
    expect(options(AudioChannel.FC)).toEqual(["__none__", "centre-ir"]);
    expect(options(AudioChannel.SL)).toEqual(["__none__"]);
  });

  it("names each speaker's picker after its speaker", () => {
    const wrapper = mountConvolution(convolution(), layoutSpeakers("5.1"));

    const trigger = wrapper.get(`#dsp-ir-${AudioChannel.SL}`);
    expect(
      wrapper.get(`label[for="dsp-ir-${AudioChannel.SL}"]`).text(),
    ).toContain("side_left");
    expect(trigger.attributes("role")).toBe("combobox");
  });

  it("names the chosen impulse response once the library has loaded", async () => {
    let resolveLibrary: (irs: DSPIRMetadata[]) => void = () => undefined;
    apiMock.getDSPIRs.mockReturnValue(
      new Promise<DSPIRMetadata[]>((resolve) => (resolveLibrary = resolve)),
    );
    const wrapper = mountConvolution(
      convolution({ [AudioChannel.FC]: "centre-ir" }),
      layoutSpeakers("5.1"),
    );
    const trigger = wrapper.get(`#dsp-ir-${AudioChannel.FC}`);
    expect(trigger.text()).toBe("settings.dsp.convolution.missing");

    resolveLibrary([
      {
        ir_id: "centre-ir",
        name: "Centre room",
        sample_rate: 48000,
        channels: 1,
        duration: 0.04,
      },
    ]);
    await flushPromises();

    expect(trigger.text()).toBe("Centre room");
  });
});

function mountConvolution(
  filter: ConvolutionFilter,
  speakers: AudioChannel[],
  stubs: Record<string, object> = {},
) {
  return mount(DSPConvolution, {
    props: { modelValue: filter, speakers },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        DSPIRManager: true,
        DSPSlider: true,
        DSPHelp: true,
        ...stubs,
      },
    },
  });
}

function speakerLabels(wrapper: ReturnType<typeof mountConvolution>) {
  return wrapper.findAll('label[for^="dsp-ir-"]').map((label) => label.text());
}

function speakerSelect(
  wrapper: ReturnType<typeof mountConvolution>,
  channel: AudioChannel,
) {
  const index = wrapper
    .findAll('label[for^="dsp-ir-"]')
    .findIndex((label) => label.attributes("for") === `dsp-ir-${channel}`);
  // the first select is the stereo one
  return wrapper.findAllComponents(Select)[index + 1];
}
