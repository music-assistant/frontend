<template>
  <RoomCorrectionProfiles
    :key="playerId"
    :player-id="playerId"
    :player-name="player?.name ?? playerId"
    @measure="router.push({ name: 'adjustplayersound', params: { playerId } })"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import RoomCorrectionProfiles from "@/components/room-correction/RoomCorrectionProfiles.vue";
import { api } from "@/plugins/api";

const props = defineProps<{ playerId: string }>();

const router = useRouter();
const player = computed(() => api.players[props.playerId]);
</script>
