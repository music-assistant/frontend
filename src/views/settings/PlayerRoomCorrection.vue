<template>
  <RoomCorrectionProfiles
    :key="playerId"
    :player-id="playerId"
    :player-name="player?.name ?? playerId"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import RoomCorrectionProfiles from "@/components/room-correction/RoomCorrectionProfiles.vue";
import { api } from "@/plugins/api";

const props = defineProps<{ playerId: string }>();

const player = computed(() => api.players[props.playerId]);
</script>
