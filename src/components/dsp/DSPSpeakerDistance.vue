<template>
  <div>
    <DSPSlider
      v-for="channel in channels"
      :key="channel"
      :model-value="filter.distances[channel] ?? 0"
      :type="{
        min: 0,
        max: MAX_DISTANCE_METRES,
        step: 0.1,
        label: $t(channelLabelKey(channel)),
        unit: 'm',
        is_log: false,
        decimals: 1,
      }"
      @update:model-value="(value) => setDistance(channel, value)"
    />
    <DSPHelp :text="$t('settings.dsp.speaker_distance.help')" />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import {
  AudioChannel,
  type SpeakerDistanceFilter,
} from "@/plugins/api/interfaces";
import {
  channelLabelKey,
  channelsIncludingStored,
} from "@/helpers/dspChannels";
import DSPHelp from "./DSPHelp.vue";
import DSPSlider from "./DSPSlider.vue";

const MAX_DISTANCE_METRES = 50;

const props = defineProps<{
  // the speakers of the player
  speakers: AudioChannel[];
  // leaves out a speaker with a stored setting that the player does not have
  onlySpeakers?: boolean;
}>();

const filter = defineModel<SpeakerDistanceFilter>({ required: true });

const channels = computed(() =>
  props.onlySpeakers
    ? props.speakers
    : channelsIncludingStored(
        props.speakers,
        Object.keys(filter.value.distances) as AudioChannel[],
      ),
);

const setDistance = (channel: AudioChannel, value: number) => {
  const distances = { ...filter.value.distances };
  // a speaker without a distance is not delayed, which is what 0 shows
  if (value > 0) {
    distances[channel] = value;
  } else {
    delete distances[channel];
  }
  filter.value.distances = distances;
};
</script>
