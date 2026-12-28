import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DSPConvolution from "@/components/dsp/DSPConvolution.vue";
import DSPIRManager from "@/components/dsp/DSPIRManager.vue";
import { Select } from "@/components/ui/select";
import { areDspFilterEqual } from "@/helpers/audioProcessing";
import { layoutSpeakers } from "@/helpers/dspChannels";
import {
  AudioChannel,
  DSPFilterType,
  type ConvolutionFilter,
  type DSPIRMetadata,
} from "@/plugins/api/interfaces";
import {
  openSelect,
  pickSelectOption,
  selectOptions,
} from "../../fixtures/rekaSelect";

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

const libraryIR = (irId: string, name: string): DSPIRMetadata => ({
  ir_id: irId,
  name,
  sample_rate: 48000,
  channels: 1,
  duration: 0.04,
});

const LIBRARY = [
  libraryIR("stereo-ir", "Stereo room"),
  libraryIR("left-ir", "Left room"),
  libraryIR("centre-ir", "Centre room"),
  libraryIR("surround-ir", "Surround room"),
];

// the select listboxes are portalled out of the wrapper, so tear them down even
// when an assertion fails
enableAutoUnmount(afterEach);

describe("DSPConvolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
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
    expect(wrapper.get('label[for="dsp-ir"]').text()).toBe(
      "settings.dsp.convolution.stereo_stream",
    );
    expect(wrapper.get("#dsp-ir").attributes("aria-describedby")).toBe(
      "dsp-ir-help",
    );
    expect(wrapper.get("#dsp-ir-help").text()).toBe(
      "settings.dsp.convolution.stereo_stream_help",
    );
  });

  it("leaves out the stereo choice on a set, and still opens the library", async () => {
    const wrapper = mountConvolution(
      convolution(),
      layoutSpeakers("5.1"),
      {},
      true,
    );

    expect(wrapper.text()).not.toContain(
      "settings.dsp.convolution.stereo_stream",
    );
    expect(wrapper.find("#dsp-ir").exists()).toBe(false);
    const libraryButton = wrapper
      .findAll("button")
      .find((button) =>
        button.text().includes("settings.dsp.convolution.manage_irs"),
      );
    await libraryButton?.trigger("click");
    expect(wrapper.findComponent(DSPIRManager).props("modelValue")).toBe(true);
  });

  it("keeps the stored stereo impulse response of a set when a speaker gets another", async () => {
    apiMock.getDSPIRs.mockResolvedValue(LIBRARY);
    const filter = convolution();
    const wrapper = mountConvolution(filter, layoutSpeakers("5.1"), {}, true);
    await flushPromises();
    expect(wrapper.findAllComponents(Select)).toHaveLength(6);

    await pickSelectOption(wrapper, `#dsp-ir-${AudioChannel.FL}`, "Left room");

    expect(filter).toEqual(convolution({ [AudioChannel.FL]: "left-ir" }));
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

  it("leaves out a stored speaker the player does not have, and keeps its impulse response", async () => {
    apiMock.getDSPIRs.mockResolvedValue(LIBRARY);
    const filter = convolution({ [AudioChannel.SL]: "surround-ir" });
    const wrapper = mountConvolution(
      filter,
      [AudioChannel.FL, AudioChannel.FR, AudioChannel.FC],
      {},
      true,
    );
    await flushPromises();
    expect(speakerLabels(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.channels.front_center",
    ]);

    await pickSelectOption(wrapper, `#dsp-ir-${AudioChannel.FL}`, "Left room");

    expect(filter.per_channel_irs).toEqual({
      [AudioChannel.FL]: "left-ir",
      [AudioChannel.SL]: "surround-ir",
    });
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

  it("assigns the picked impulse response to its speaker only", async () => {
    apiMock.getDSPIRs.mockResolvedValue(LIBRARY);
    const filter = convolution({
      [AudioChannel.FL]: "left-ir",
      [AudioChannel.FC]: "centre-ir",
    });
    const wrapper = mountConvolution(filter, layoutSpeakers("5.1"));
    await flushPromises();

    await pickSelectOption(
      wrapper,
      `#dsp-ir-${AudioChannel.SL}`,
      "Surround room",
    );

    expect(filter).toEqual(
      convolution({
        [AudioChannel.FL]: "left-ir",
        [AudioChannel.FC]: "centre-ir",
        [AudioChannel.SL]: "surround-ir",
      }),
    );
  });

  it("changes only the stereo impulse response from the stereo picker", async () => {
    apiMock.getDSPIRs.mockResolvedValue(LIBRARY);
    const filter = convolution({ [AudioChannel.FC]: "centre-ir" });
    const wrapper = mountConvolution(filter, layoutSpeakers("5.1"));
    await flushPromises();

    await pickSelectOption(wrapper, "#dsp-ir", "Left room");

    expect(filter).toEqual({
      ...convolution({ [AudioChannel.FC]: "centre-ir" }),
      ir_id: "left-ir",
    });
  });

  it("matches its preset again after a speaker's impulse response is cleared", async () => {
    apiMock.getDSPIRs.mockResolvedValue(LIBRARY);
    const preset = convolution({ [AudioChannel.FL]: "left-ir" });
    const filter = convolution({
      [AudioChannel.FL]: "left-ir",
      [AudioChannel.FC]: "centre-ir",
    });
    const wrapper = mountConvolution(filter, layoutSpeakers("5.1"));
    await flushPromises();
    expect(areDspFilterEqual(filter, preset)).toBe(false);

    await pickSelectOption(
      wrapper,
      `#dsp-ir-${AudioChannel.FC}`,
      "settings.dsp.convolution.none",
    );

    expect(filter).toEqual(preset);
    expect(areDspFilterEqual(filter, preset)).toBe(true);
  });

  it.each([
    [
      AudioChannel.FC,
      ["settings.dsp.convolution.none", "settings.dsp.convolution.missing"],
    ],
    [AudioChannel.SL, ["settings.dsp.convolution.none"]],
  ])(
    "offers %s only its own unavailable impulse response",
    async (channel, expected) => {
      const wrapper = mountConvolution(
        convolution({ [AudioChannel.FC]: "centre-ir" }),
        layoutSpeakers("5.1"),
      );
      await flushPromises();

      await openSelect(wrapper, `#dsp-ir-${channel}`);

      expect(selectOptions().map((option) => option.textContent)).toEqual(
        expected,
      );
    },
  );

  it("lists an upload on a 5.1 player without assigning it", async () => {
    const filter = convolution({ [AudioChannel.FC]: "centre-ir" });
    const wrapper = mountConvolution(filter, layoutSpeakers("5.1"));
    await flushPromises();

    wrapper
      .findComponent(DSPIRManager)
      .vm.$emit("uploaded", libraryIR("new-ir", "New room"));
    await flushPromises();

    expect(filter).toEqual(convolution({ [AudioChannel.FC]: "centre-ir" }));
    await openSelect(wrapper, `#dsp-ir-${AudioChannel.SL}`);
    expect(
      selectOptions().some((option) =>
        option.textContent?.startsWith("New room"),
      ),
    ).toBe(true);
  });

  it("selects an upload on a stereo player", async () => {
    const filter = convolution();
    const wrapper = mountConvolution(filter, layoutSpeakers("stereo"));
    await flushPromises();

    wrapper
      .findComponent(DSPIRManager)
      .vm.$emit("uploaded", libraryIR("new-ir", "New room"));
    await flushPromises();

    expect(filter).toEqual({ ...convolution(), ir_id: "new-ir" });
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
  onlySpeakers = false,
) {
  return mount(DSPConvolution, {
    props: { modelValue: filter, speakers, onlySpeakers },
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
