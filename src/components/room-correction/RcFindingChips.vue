<template>
  <div class="flex flex-wrap gap-1.5 pt-1">
    <span
      v-for="channel in channels"
      :key="channel"
      class="flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs text-foreground"
    >
      <span
        class="size-2 rounded-full"
        :style="{ backgroundColor: channelColor(channel) }"
      ></span>
      <span class="inline-block first-letter:uppercase">
        {{ speakerName(channel) }}
      </span>
    </span>
    <span
      v-if="status"
      class="rounded-full bg-muted px-2 py-0.5 text-xs"
      :class="corrected ? 'text-foreground' : 'text-muted-foreground'"
    >
      {{ status }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { channelColor } from "@/helpers/about_room";
import { speakerName } from "@/helpers/room_correction_measuring";

defineProps<{
  channels: string[];
  status: string | null;
  corrected: boolean;
}>();
</script>
