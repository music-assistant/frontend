<template>
  <div>
    <DSPSlider
      v-for="channel in speakers"
      :key="channel"
      :model-value="filter.distances?.[channel] ?? 0"
      :type="{
        min: 0,
        max: 50,
        step: 0.1,
        label: $t(`settings.dsp.channels.${channel}`),
        unit: 'm',
        is_log: false,
        decimals: 1,
      }"
      @update:model-value="(value) => setDistance(channel, value)"
    />
    <DSPHelp :text="$t('settings.dsp.delay.help')" />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AudioChannel, type DelayFilter } from "@/plugins/api/interfaces";
import { channelsIncludingStored } from "@/helpers/dspChannels";
import DSPHelp from "./DSPHelp.vue";
import DSPSlider from "./DSPSlider.vue";

const props = defineProps<{
  layoutChannels: AudioChannel[];
}>();

const filter = defineModel<DelayFilter>({ required: true });

const speakers = computed(() =>
  channelsIncludingStored(
    props.layoutChannels,
    Object.keys(filter.value.distances ?? {}) as AudioChannel[],
  ).filter(
    (channel) =>
      channel !== AudioChannel.ALL && channel !== AudioChannel.UNKNOWN,
  ),
);

const setDistance = (channel: AudioChannel, value: number) => {
  if (Number.isNaN(value)) return;
  filter.value.distances = {
    ...filter.value.distances,
    [channel]: Math.min(50, Math.max(0, value)),
  };
};
</script>
