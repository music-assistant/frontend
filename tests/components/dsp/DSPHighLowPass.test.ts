import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import DSPHighLowPass from "@/components/dsp/DSPHighLowPass.vue";
import { layoutSpeakers } from "@/helpers/dspChannels";
import {
  AudioChannel,
  DSPFilterType,
  HighLowPassMode,
  type HighLowPassFilter,
} from "@/plugins/api/interfaces";

describe("DSPHighLowPass speaker", () => {
  it("offers all speakers, left and right on a stereo player", () => {
    const wrapper = mountFilter(AudioChannel.ALL, layoutSpeakers("stereo"));

    expect(speakerOptions(wrapper)).toEqual([
      AudioChannel.ALL,
      AudioChannel.FL,
      AudioChannel.FR,
    ]);
    expect(wrapper.find("#hlp-channel-help").exists()).toBe(false);
  });

  it("tells on a 5.1 player that all speakers leaves the subwoofer alone", () => {
    const wrapper = mountFilter(AudioChannel.ALL, layoutSpeakers("5.1"));

    expect(speakerOptions(wrapper)).toContain(AudioChannel.LFE);
    expect(wrapper.get("#hlp-channel-help").text()).toBe(
      "On a 5.1 or 7.1 stream, All leaves the subwoofer channel alone. To filter that channel, pick Subwoofer.",
    );
    expect(wrapper.get("#hlp-channel").attributes("aria-describedby")).toBe(
      "hlp-channel-help",
    );
  });

  it("names its select and shows an unknown stored speaker readably", () => {
    const wrapper = mountFilter(AudioChannel.UNKNOWN, layoutSpeakers("stereo"));

    expect(wrapper.get('label[for="hlp-channel"]').text()).toBe(
      "This filter will be applied to",
    );
    expect(wrapper.get('[data-value="unknown"]').text()).toBe(
      "Unknown speaker",
    );
  });
});

function mountFilter(channel: AudioChannel, speakers: AudioChannel[]) {
  const filter: HighLowPassFilter = {
    type: DSPFilterType.HIGH_LOW_PASS,
    enabled: true,
    mode: HighLowPassMode.HIGH_PASS,
    frequency: 80,
    slope: 12,
    channel,
  };
  return mount(DSPHighLowPass, {
    props: { modelValue: filter, speakers },
    global: {
      stubs: {
        DSPSlider: true,
        DSPHelp: true,
        // the options render in a portal once the select opens
        SelectContent: { template: "<div><slot /></div>" },
        SelectItem: {
          props: ["value"],
          template: '<div class="option" :data-value="value"><slot /></div>',
        },
      },
    },
  });
}

function speakerOptions(wrapper: ReturnType<typeof mountFilter>) {
  return wrapper
    .findAll(".option")
    .map((option) => option.attributes("data-value"));
}
