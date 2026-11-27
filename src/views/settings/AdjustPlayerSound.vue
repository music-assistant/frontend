<template>
  <RoomCorrectionWizard
    ref="wizard"
    :key="playerId"
    :player-id="playerId"
    :player-name="player?.name ?? playerId"
    @close="close"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import RoomCorrectionWizard from "@/components/room-correction/RoomCorrectionWizard.vue";
import { routeScreen } from "@/composables/room-correction/useResultScreen";
import { api } from "@/plugins/api";

const props = defineProps<{ playerId: string }>();

const route = useRoute();
const router = useRouter();
const wizard = useTemplateRef("wizard");

// Escape and the back gesture leave through the router
onBeforeRouteLeave(
  (to) => wizard.value?.confirmLeave(() => leaveTo(to.fullPath)) ?? true,
);

const player = computed(() => api.players[props.playerId]);

// leaves for the route the wizard held back, once the user confirmed
function leaveTo(path: string) {
  if (router.options.history.state.back === path) router.back();
  else void router.push(path);
}

// a session loaded again opens on Listen, so the screens' history entries match
onMounted(() => {
  if (route.query.screen) {
    const query = { ...route.query };
    delete query.screen;
    void router.replace({ query });
  }
});

function leaveScreens(): Promise<void> {
  if (routeScreen(route) === "listen") return Promise.resolve();
  return new Promise((resolve) => {
    const stop = router.afterEach(() => {
      stop();
      resolve();
    });
    router.back();
  });
}

// the wizard leaves no history entry of its own, so back from the room correction page never opens it again
async function close() {
  await leaveScreens();
  const back = router.options.history.state.back;
  const previous = typeof back === "string" ? router.resolve(back) : null;
  if (
    previous?.name === "playerroomcorrection" &&
    previous.params.playerId === props.playerId
  ) {
    router.back();
  } else {
    void router.replace({
      name: "playerroomcorrection",
      params: { playerId: props.playerId },
    });
  }
}
</script>
