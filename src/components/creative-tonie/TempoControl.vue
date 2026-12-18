<template>
  <div class="flex flex-wrap items-center gap-2 text-xs">
    <Gauge class="size-4 text-muted-foreground" aria-hidden="true" />
    <label :for="selectId" class="text-muted-foreground">
      {{ $t("providers.creative_tonie.tempo.label") }}
    </label>
    <NativeSelect
      :id="selectId"
      v-model="selected"
      class="h-7 py-0 text-xs"
      :disabled="disabled"
    >
      <NativeSelectOption
        v-for="option in options"
        :key="option"
        :value="option"
      >
        {{ optionLabel(option) }}
      </NativeSelectOption>
    </NativeSelect>
    <Button
      v-if="suggestion !== null && suggestion !== tempo && !disabled"
      variant="outline"
      size="xs"
      @click="emit('change', suggestion)"
    >
      {{ $t("providers.creative_tonie.tempo.fit", [tempoPercent(suggestion)]) }}
    </Button>
    <span v-else-if="tooLong" class="text-destructive">
      {{ $t("providers.creative_tonie.tempo.too_long", [maxPercent]) }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { TEMPO_STEPS, tempoPercent } from "@/helpers/creative_tonie";
import { $t } from "@/plugins/i18n";
import { Gauge } from "@lucide/vue";
import { computed, useId } from "vue";

const props = defineProps<{
  // the tempo of the draft, 1 is normal
  tempo: number;
  maxTempo: number;
  // the smallest tempo at which the draft fits, null when none does
  suggestion: number | null;
  // the draft has no new tracks, or is being saved
  disabled: boolean;
}>();

const emit = defineEmits<{
  change: [tempo: number];
}>();

const selectId = useId();
const selected = computed({
  get: () => props.tempo,
  set: (value) => emit("change", Number(value)),
});
const maxPercent = computed(() => tempoPercent(props.maxTempo));
const tooLong = computed(() => props.suggestion === null && !props.disabled);

// the fixed steps, plus the tempo of the draft when it is a suggested one
const options = computed(() =>
  [...new Set([...TEMPO_STEPS, props.tempo])]
    .filter((step) => step <= props.maxTempo)
    .sort((a, b) => a - b),
);

function optionLabel(option: number): string {
  return option === 1
    ? $t("providers.creative_tonie.tempo.normal")
    : $t("providers.creative_tonie.tempo.faster", [tempoPercent(option)]);
}
</script>
