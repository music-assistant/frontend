<template>
  <div class="flex flex-wrap gap-4 text-sm text-muted-foreground">
    <span
      v-for="channel in channels"
      :key="channel"
      class="flex items-center gap-1.5"
    >
      <span
        class="h-0.5 w-4 rounded-full"
        :style="{ backgroundColor: channelColor(channel) }"
      ></span>
      <span class="inline-block first-letter:uppercase">
        {{ speakerName(channel) }}
      </span>
    </span>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { channelColor } from "@/helpers/about_room";
import { speakerName } from "@/helpers/room_correction_measuring";

defineProps<{ channels: string[] }>();
</script>
