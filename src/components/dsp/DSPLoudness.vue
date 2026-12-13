<template>
  <div>
    <DSPSlider
      v-if="loudness.reference_volume != null"
      v-model="referenceVolume"
      :type="{
        min: 1,
        max: 100,
        step: 1,
        label: $t('settings.dsp.loudness.reference_volume'),
        unit: '',
        is_log: false,
        decimals: 0,
      }"
    />
    <div v-else class="flex items-center gap-4 p-4">
      <span class="min-w-[100px] pl-2 text-muted-foreground">
        {{ $t("settings.dsp.loudness.reference_volume") }}
      </span>
      <span>{{ $t("settings.dsp.loudness.automatic") }}</span>
    </div>
    <div class="grid gap-3 px-4 pb-4">
      <Button
        variant="outline"
        class="justify-self-start"
        :disabled="!currentVolume"
        @click="referenceVolume = currentVolume!"
      >
        {{ $t("settings.dsp.loudness.use_current") }}
      </Button>
      <p
        v-if="currentVolume === null"
        class="text-sm"
        data-testid="loudness-no-volume"
      >
        {{ $t("settings.dsp.loudness.no_volume") }}
      </p>
      <p v-if="nowLine" class="text-sm" data-testid="loudness-now">
        {{ nowLine }}
      </p>
    </div>
    <DSPHelp :text="$t('settings.dsp.loudness.help')" />
    <DSPHelp :text="$t('settings.dsp.loudness.quieter_hint')" />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/helpers/audioProcessing";
import { api } from "@/plugins/api";
import {
  DSPFilterType,
  type LoudnessFilter,
  PlaybackState,
} from "@/plugins/api/interfaces";
import { $t, i18n } from "@/plugins/i18n";
import DSPHelp from "./DSPHelp.vue";
import DSPSlider from "./DSPSlider.vue";

const props = defineProps<{ playerId: string }>();
const loudness = defineModel<LoudnessFilter>({ required: true });

const currentVolume = computed(
  () => api.players[props.playerId]?.volume_level ?? null,
);
const referenceVolume = computed({
  get: () => loudness.value.reference_volume ?? 0,
  set: (volume: number) => (loudness.value.reference_volume = volume),
});
const bassDb = computed(() => {
  // a stopped queue keeps the stream details of its last stream
  const queueOutputs = Object.values(api.queues)
    .filter((queue) => queue.active && queue.state === PlaybackState.PLAYING)
    .flatMap(
      (queue) =>
        queue.current_item?.streamdetails?.audio_processing?.outputs ?? [],
    );
  const sourceOutputs = Object.values(api.players).flatMap(
    (player) => player.active_source_audio?.outputs ?? [],
  );
  const output = [...queueOutputs, ...sourceOutputs].find((item) =>
    item.player_ids.includes(props.playerId),
  );
  const playing = output?.dsp.filters.find(
    (filter): filter is LoudnessFilter =>
      filter.type === DSPFilterType.LOUDNESS,
  );
  return playing?.bass_db ?? null;
});
const nowLine = computed(() => {
  if (bassDb.value === null) return null;
  return bassDb.value > 0
    ? $t("settings.dsp.loudness.now", {
        bass: formatNumber(bassDb.value, 1, i18n.global.locale.value),
      })
    : $t("settings.dsp.loudness.now_none");
});
</script>
