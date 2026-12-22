import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DSPConvolution from "@/components/dsp/DSPConvolution.vue";
import { channelsForLayout } from "@/helpers/dspChannels";
import {
  AudioChannel,
  DSPFilterType,
  type ConvolutionFilter,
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

const convolution = (): ConvolutionFilter => ({
  type: DSPFilterType.CONVOLUTION,
  enabled: true,
  ir_id: "stereo-ir",
  gain: 0,
  per_channel_irs: { [AudioChannel.FC]: "centre-ir" },
});

describe("DSPConvolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.getDSPIRs.mockResolvedValue([]);
  });

  it("keeps the stereo impulse response picker on a 4.0 layout", () => {
    const wrapper = mount(DSPConvolution, {
      props: {
        modelValue: { ...convolution(), per_channel_irs: {} },
        layoutChannels: channelsForLayout("4.0"),
      },
      global: {
        mocks: { $t: (key: string) => key },
        stubs: {
          DSPIRManager: true,
          DSPSlider: true,
          DSPHelp: true,
        },
      },
    });

    expect(wrapper.text()).toContain("settings.dsp.convolution.stereo_stream");
    expect(wrapper.text()).toContain(
      "settings.dsp.convolution.speaker_responses",
    );
    expect(wrapper.text()).toContain("settings.dsp.channels.BL");
    expect(wrapper.text()).not.toContain("settings.dsp.channels.FC");
  });

  it("keeps a stored centre impulse response visible after the layout shrinks to 4.0", () => {
    const wrapper = mount(DSPConvolution, {
      props: {
        modelValue: convolution(),
        layoutChannels: channelsForLayout("4.0"),
      },
      global: {
        mocks: { $t: (key: string) => key },
        stubs: {
          DSPIRManager: true,
          DSPSlider: true,
          DSPHelp: true,
        },
      },
    });

    expect(wrapper.text()).toContain("settings.dsp.channels.FC");
  });

  it("shows only the stereo picker on a stereo layout", () => {
    const wrapper = mount(DSPConvolution, {
      props: {
        modelValue: convolution(),
        layoutChannels: channelsForLayout("off"),
      },
      global: {
        mocks: { $t: (key: string) => key },
        stubs: {
          DSPIRManager: true,
          DSPSlider: true,
          DSPHelp: true,
        },
      },
    });

    expect(wrapper.text()).toContain(
      "settings.dsp.convolution.impulse_response",
    );
    expect(wrapper.text()).not.toContain(
      "settings.dsp.convolution.speaker_responses",
    );
  });
});
