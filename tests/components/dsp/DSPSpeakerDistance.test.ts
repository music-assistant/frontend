import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import DSPSpeakerDistance from "@/components/dsp/DSPSpeakerDistance.vue";
import DSPSlider from "@/components/dsp/DSPSlider.vue";
import { channelLabelKey, layoutSpeakers } from "@/helpers/dspChannels";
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

  it("leaves out a stored speaker the player does not have, and keeps its distance", async () => {
    const wrapper = mountDistance(
      { [AudioChannel.SL]: 2 },
      [AudioChannel.FL, AudioChannel.FR, AudioChannel.FC],
      true,
    );
    expect(sliderLabels(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.channels.front_center",
    ]);

    await distanceField(wrapper, AudioChannel.FL).setValue("3.5");

    expect(model(wrapper).distances).toEqual({
      [AudioChannel.FL]: 3.5,
      [AudioChannel.SL]: 2,
    });
  });

  it("stores a typed distance and leaves out a speaker set back to 0", async () => {
    const wrapper = mountDistance(
      { [AudioChannel.FL]: 3 },
      layoutSpeakers("stereo"),
    );

    await distanceField(wrapper, AudioChannel.FR).setValue("2.5");
    await distanceField(wrapper, AudioChannel.FL).setValue("0");

    expect(model(wrapper).distances).toEqual({ [AudioChannel.FR]: 2.5 });
  });

  it("takes a distance of at most 50 m", async () => {
    const wrapper = mountDistance({}, layoutSpeakers("stereo"));

    await distanceField(wrapper, AudioChannel.FR).setValue("49.5");
    expect(model(wrapper).distances).toEqual({ [AudioChannel.FR]: 49.5 });

    await distanceField(wrapper, AudioChannel.FR).setValue("70");
    expect(model(wrapper).distances).toEqual({ [AudioChannel.FR]: 50 });
  });

  it("names each slider thumb after its speaker", () => {
    const wrapper = mountDistance({}, layoutSpeakers("stereo"));

    expect(
      wrapper
        .findAll('[role="slider"]')
        .map((thumb) => thumb.attributes("aria-label")),
    ).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.channels.front_right",
    ]);
  });
});

function mountDistance(
  distances: SpeakerDistanceFilter["distances"],
  speakers: AudioChannel[],
  onlySpeakers = false,
) {
  return mount(DSPSpeakerDistance, {
    props: {
      modelValue: {
        type: DSPFilterType.SPEAKER_DISTANCE,
        enabled: true,
        distances,
      },
      speakers,
      onlySpeakers,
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

function distanceField(
  wrapper: ReturnType<typeof mountDistance>,
  channel: AudioChannel,
) {
  return wrapper.get(`input[aria-label="${channelLabelKey(channel)}"]`);
}

function model(
  wrapper: ReturnType<typeof mountDistance>,
): SpeakerDistanceFilter {
  return wrapper.props("modelValue") as SpeakerDistanceFilter;
}
