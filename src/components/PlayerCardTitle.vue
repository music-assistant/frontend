<template>
  <!-- on a phone the tags wrap under a long name instead of taking its width -->
  <div
    class="player-card-title flex min-w-0 items-center gap-1.5 max-md:flex-wrap max-md:gap-y-0.5"
  >
    <span
      class="player-card-name flex min-w-0 text-sm font-medium max-md:max-w-full max-md:shrink-0"
      :class="{ 'max-md:pe-1': selected }"
    >
      <span class="truncate">{{ playerName }}</span>
      <!-- kept out of the cut, so a long name still shows its synced count -->
      <span v-if="syncedCount" class="shrink-0 whitespace-pre">{{
        ` ${syncedCount}`
      }}</span>
    </span>
    <Badge
      v-if="selected"
      as="span"
      variant="default"
      class="selected-player-indicator h-5 px-2 py-0 text-[11px] leading-none shadow-none md:ml-1"
    >
      {{ $t("player_tip.selected") }}
    </Badge>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";

defineProps<{
  playerName: string;
  /** "+N" when N other players are synced to this one. */
  syncedCount?: string;
  selected?: boolean;
}>();
</script>
