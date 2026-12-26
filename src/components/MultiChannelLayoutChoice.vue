<template>
  <!-- a single layout is no choice -->
  <div v-if="options.length > 1" class="space-y-2">
    <Label for="multi-channel-layout">
      {{ $t("settings.multi_channel.layout") }}
    </Label>
    <Select
      :model-value="layout"
      :disabled="disabled"
      @update:model-value="layout = $event as ChannelLayout"
    >
      <SelectTrigger id="multi-channel-layout" class="w-full">
        <!-- the name alone: the text of an option holds its speakers as well -->
        <SelectValue>
          {{ layout ? getChannelLayoutLabel(layout) : "" }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent class="max-w-(--reka-select-trigger-width)">
        <SelectItem v-for="option in options" :key="option" :value="option">
          <div>
            <div>{{ getChannelLayoutLabel(option) }}</div>
            <div
              v-if="showSpeakers"
              data-testid="multi-channel-layout-speakers"
              class="text-xs text-muted-foreground"
            >
              {{ getSpeakersText(option) }}
            </div>
          </div>
        </SelectItem>
      </SelectContent>
    </Select>
  </div>
</template>

<script setup lang="ts">
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
