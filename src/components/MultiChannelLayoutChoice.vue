<template>
  <!-- a single layout is no choice -->
  <FieldSet
    v-if="options.length > 1"
    class="gap-3"
    :class="{ 'pb-3': showSpeakers }"
  >
    <FieldLegend variant="label" class="mb-0">
      {{ $t("settings.multi_channel.layout") }}
    </FieldLegend>
    <RadioGroup
      :model-value="layout"
      :disabled="disabled"
      class="gap-2"
      @update:model-value="layout = $event as ChannelLayout"
    >
      <Field v-for="option in options" :key="option" orientation="horizontal">
        <RadioGroupItem
          :id="`multi-channel-layout-${option}`"
          :value="option"
        />
        <FieldLabel
          v-if="!showSpeakers"
          :for="`multi-channel-layout-${option}`"
          class="font-normal"
        >
          {{ getChannelLayoutLabel(option) }}
        </FieldLabel>
        <FieldContent v-else class="gap-0">
          <FieldLabel
            :for="`multi-channel-layout-${option}`"
            class="font-normal"
          >
            {{ getChannelLayoutLabel(option) }}
          </FieldLabel>
          <FieldDescription
            data-testid="multi-channel-layout-speakers"
            class="text-xs"
          >
            {{ getSpeakersText(option) }}
          </FieldDescription>
        </FieldContent>
      </Field>
    </RadioGroup>
  </FieldSet>
</template>

<script setup lang="ts">
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  getLayoutChannelLabelKey,
  hasWideLayout,
  type MultiChannelLayouts,
} from "@/helpers/multi_channel";
import { getChannelLayoutLabel } from "@/helpers/players";
import type { ChannelLayout } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

const props = defineProps<{
  // the layouts to pick from, in the order they show
  layouts: MultiChannelLayouts;
  disabled: boolean;
}>();

const layout = defineModel<ChannelLayout>();

const options = computed(() => Object.keys(props.layouts) as ChannelLayout[]);

// a wide layout is named by its numbers, which tell nothing about its speakers
const showSpeakers = computed(() => hasWideLayout(props.layouts));

function getSpeakersText(option: ChannelLayout): string {
  const channels = props.layouts[option] ?? [];
  return channels
    .map((channel) => $t(getLayoutChannelLabelKey(channels, channel)))
    .join(", ");
}
</script>
