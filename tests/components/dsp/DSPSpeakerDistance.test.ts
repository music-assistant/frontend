import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import DSPSpeakerDistance from "@/components/dsp/DSPSpeakerDistance.vue";
import DSPSlider from "@/components/dsp/DSPSlider.vue";
import { layoutSpeakers } from "@/helpers/dspChannels";
import {
  AudioChannel,
  DSPFilterType,
  type SpeakerDistanceFilter,
} from "@/plugins/api/interfaces";

describe("DSPSpeakerDistance", () => {
  it("offers a distance for each speaker of a 7.1 player", () => {
    const wrapper = mountDistance({}, layoutSpeakers("7.1"));

    expect(sliderLabels(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.channels.front_center",
      "settings.multi_channel.channels.lfe",
      "settings.multi_channel.channels.side_left",
      "settings.multi_channel.channels.side_right",
      "settings.multi_channel.channels.back_left",
      "settings.multi_channel.channels.back_right",
    ]);
  });

  it("keeps a stored rear distance visible on a 5.1 player", () => {
    const wrapper = mountDistance(
      { [AudioChannel.BL]: 2.5 },
      layoutSpeakers("5.1"),
    );

    expect(sliderLabels(wrapper)).toContain(
      "settings.multi_channel.channels.back_left",
    );
  });

  it("stores a distance and leaves out a speaker set back to 0", async () => {
    const wrapper = mountDistance(
      { [AudioChannel.FL]: 3 },
      layoutSpeakers("stereo"),
    );
    const [left, right] = wrapper.findAllComponents(DSPSlider);

    await right.vm.$emit("update:modelValue", 2.5);
    await left.vm.$emit("update:modelValue", 0);

    expect(model(wrapper).distances).toEqual({ [AudioChannel.FR]: 2.5 });
  });
});

function mountDistance(
  distances: SpeakerDistanceFilter["distances"],
  speakers: AudioChannel[],
) {
  return mount(DSPSpeakerDistance, {
    props: {
      modelValue: {
        type: DSPFilterType.SPEAKER_DISTANCE,
        enabled: true,
        distances,
      },
      speakers,
    },
    global: {
      stubs: { DSPHelp: true },
      mocks: { $t: (key: string) => key },
    },
  });
}

function sliderLabels(wrapper: ReturnType<typeof mountDistance>): string[] {
  return wrapper
    .findAllComponents(DSPSlider)
    .map((slider) => (slider.props("type") as { label: string }).label);
}

function model(
  wrapper: ReturnType<typeof mountDistance>,
): SpeakerDistanceFilter {
  return wrapper.props("modelValue") as SpeakerDistanceFilter;
}
