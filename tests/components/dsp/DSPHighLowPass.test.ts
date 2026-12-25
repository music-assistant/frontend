import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import DSPHighLowPass from "@/components/dsp/DSPHighLowPass.vue";
import { layoutSpeakers } from "@/helpers/dspChannels";
import {
  AudioChannel,
  DSPFilterType,
  HighLowPassMode,
  type HighLowPassFilter,
} from "@/plugins/api/interfaces";
import {
  openSelect,
  pickSelectOption,
  selectOptions,
} from "../../fixtures/rekaSelect";

// the select listbox is portalled out of the wrapper, so tear it down even when
// an assertion fails
enableAutoUnmount(afterEach);

describe("DSPHighLowPass speaker", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("offers all speakers, left and right on a stereo player", async () => {
    const wrapper = mountFilter(highPass(AudioChannel.ALL), "stereo");

    expect(await speakerOptions(wrapper)).toEqual(["All", "Left", "Right"]);
    expect(wrapper.find("#hlp-channel-help").exists()).toBe(false);
  });

  it("tells on a 5.1 player that all speakers leaves the subwoofer alone", async () => {
    const wrapper = mountFilter(highPass(AudioChannel.ALL), "5.1");

    expect(await speakerOptions(wrapper)).toContain("Subwoofer");
    expect(wrapper.get("#hlp-channel-help").text()).toBe(
      "On a 5.1 or 7.1 stream, All leaves the subwoofer channel alone. To filter that channel, pick Subwoofer.",
    );
    expect(wrapper.get("#hlp-channel").attributes("aria-describedby")).toBe(
      "hlp-channel-help",
    );
  });

  it("moves the filter to the picked speaker and changes nothing else", async () => {
    const filter = highPass(AudioChannel.ALL);
    const wrapper = mountFilter(filter, "5.1");

    await pickSelectOption(wrapper, "#hlp-channel", "Surround left");

    expect(filter).toEqual({
      ...highPass(AudioChannel.ALL),
      channel: AudioChannel.SL,
    });
  });

  it("names an unknown stored speaker readably and moves it to a real one", async () => {
    const filter = highPass(AudioChannel.UNKNOWN);
    const wrapper = mountFilter(filter, "stereo");

    expect(wrapper.get('label[for="hlp-channel"]').text()).toBe(
      "This filter will be applied to",
    );
    expect(await speakerOptions(wrapper)).toContain("Unknown speaker");

    await pickSelectOption(wrapper, "#hlp-channel", "Right");

    expect(filter).toEqual({
      ...highPass(AudioChannel.UNKNOWN),
      channel: AudioChannel.FR,
    });
  });
});

function highPass(channel: AudioChannel): HighLowPassFilter {
  return {
    type: DSPFilterType.HIGH_LOW_PASS,
    enabled: true,
    mode: HighLowPassMode.HIGH_PASS,
    frequency: 80,
    slope: 12,
    channel,
  };
}

function mountFilter(
  filter: HighLowPassFilter,
  layout: Parameters<typeof layoutSpeakers>[0],
) {
  return mount(DSPHighLowPass, {
    props: { modelValue: filter, speakers: layoutSpeakers(layout) },
    global: { stubs: { DSPSlider: true, DSPHelp: true } },
  });
}

async function speakerOptions(wrapper: ReturnType<typeof mountFilter>) {
  await openSelect(wrapper, "#hlp-channel");
  return selectOptions().map((option) => option.textContent?.trim());
}
