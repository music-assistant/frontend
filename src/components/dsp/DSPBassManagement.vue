<template>
  <div>
    <DSPSlider
      v-model="filter.frequency"
      :type="{
        min: 20,
        max: 200,
        step: 1,
        label: $t('settings.dsp.bass_management.frequency'),
        unit: 'Hz',
        is_log: true,
      }"
    />
    <DSPSlider
      v-model="filter.lfe_gain"
      :type="{
        min: -60,
        max: 12,
        step: 0.1,
        label: $t('settings.dsp.bass_management.lfe_gain'),
        unit: 'dB',
        is_log: false,
      }"
    />
    <DSPHelp :text="$t('settings.dsp.bass_management.help')" />
  </div>
</template>

<script setup lang="ts">
import type { BassManagementFilter } from "@/plugins/api/interfaces";
import DSPHelp from "./DSPHelp.vue";
import DSPSlider from "./DSPSlider.vue";

const filter = defineModel<BassManagementFilter>({ required: true });
</script>
