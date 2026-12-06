<template>
  <div class="player-card-title flex min-w-0 items-center gap-1.5">
    <span class="player-card-name flex min-w-0 text-sm font-medium">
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
      class="selected-player-indicator h-5 px-2 py-0 ml-1 text-[11px] leading-none shadow-none"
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
