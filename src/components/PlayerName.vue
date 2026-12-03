<template>
  <span class="flex min-w-0">
    <span class="truncate">{{ name }}</span>
    <!-- kept out of the cut, so a long name still shows its synced count -->
    <span v-if="syncedCount" class="shrink-0 whitespace-pre">{{
      ` +${syncedCount}`
    }}</span>
  </span>
</template>

<script setup lang="ts">
import { getPlayerDisplayName, getSyncedPlayerCount } from "@/helpers/players";
import type { Player } from "@/plugins/api/interfaces";
import { computed } from "vue";

/** A player's name, cut to the space it gets, with the number of players synced to it. */
const props = defineProps<{ player: Player }>();

const name = computed(() => getPlayerDisplayName(props.player));
const syncedCount = computed(() => getSyncedPlayerCount(props.player));
</script>
