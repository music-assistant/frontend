<template>
  <div class="flex flex-wrap gap-4 text-sm text-muted-foreground">
    <span
      v-for="channel in channels"
      :key="channel"
      class="flex items-center gap-1.5"
    >
      <svg class="h-0.5 w-4" aria-hidden="true">
        <line
          x2="16"
          y1="1"
          y2="1"
          stroke-width="2"
          :stroke="channelColor(channel)"
          :stroke-dasharray="channelDash(channel)?.join(' ')"
        />
      </svg>
      <span class="inline-block first-letter:uppercase">
        {{ speakerName(channel) }}
      </span>
    </span>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { channelColor, channelDash } from "@/helpers/about_room";
import { speakerName } from "@/helpers/room_correction_measuring";

defineProps<{ channels: string[] }>();
</script>
