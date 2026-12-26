<template>
  <RoomCorrectionProfiles
    :key="playerId"
    :player-id="playerId"
    :player-name="player?.name ?? playerId"
    @measure="router.push({ name: 'adjustplayersound', params: { playerId } })"
    @join="
      (sessionId) =>
        router.push({
          name: 'adjustplayersound',
          params: { playerId },
          query: { session: sessionId },
        })
    "
    @continue="continueSession"
    @adjust="
      (profileId) =>
        router.push({
          name: 'adjustplayersound',
          params: { playerId },
          query: { edit: profileId },
        })
    "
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

// an adjust session that ended meanwhile opens its profile again
function continueSession(sessionId: string, profileId: string | null) {
  void router.push({
    name: "adjustplayersound",
    params: { playerId: props.playerId },
    query: profileId
      ? { resume: sessionId, edit: profileId }
      : { resume: sessionId },
  });
}
</script>
