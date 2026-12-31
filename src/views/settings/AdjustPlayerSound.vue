<template>
  <RoomCorrectionWizard
    ref="wizard"
    :key="playerId"
    :player-id="playerId"
    :player-name="player?.name ?? playerId"
    :join-session-id="joinSessionId"
    :resume-session-id="resumeSessionId"
    :edit-profile-id="editProfileId"
    @close="close"
    @minimize="minimize"
    @result="rememberResult"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from "vue";
import {
  onBeforeRouteLeave,
  useRoute,
  useRouter,
  type LocationQueryRaw,
} from "vue-router";
import RoomCorrectionWizard from "@/components/room-correction/RoomCorrectionWizard.vue";
import { minimizedSession } from "@/composables/room-correction/useMinimizedSession";
import { useResultScreen } from "@/composables/room-correction/useResultScreen";
import { api } from "@/plugins/api";

const props = defineProps<{ playerId: string }>();

const route = useRoute();
const router = useRouter();
const wizard = useTemplateRef("wizard");
const { backToListen } = useResultScreen();

// Escape and the back gesture leave through the router
onBeforeRouteLeave(
  (to) => wizard.value?.confirmLeave(() => leaveTo(to.fullPath)) ?? true,
);

const player = computed(() => api.players[props.playerId]);
const joinSessionId = computed(() =>
  typeof route.query.session === "string" ? route.query.session : undefined,
);
const resumeSessionId = computed(() =>
  typeof route.query.resume === "string" ? route.query.resume : undefined,
);
const editProfileId = computed(() =>
  typeof route.query.edit === "string" ? route.query.edit : undefined,
);

// leaves for the route the wizard held back, once the user confirmed
async function leaveTo(path: string) {
  await backToListen();
  if (router.options.history.state.back === path) router.back();
  else void router.push(path);
}

// a session loaded again opens on Listen, so the screens' history entries match
onMounted(backToListen);

// back to this entry opens the minimized session again, not the one the address asked for
async function minimize(sessionId: string, joined: boolean) {
  const edit = minimizedSession.value?.profileId;
  await backToListen();
  await router.replace({
    query: joined
      ? { session: sessionId }
      : { resume: sessionId, ...(edit ? { edit } : {}) },
  });
  await router.push("/");
}

// a reload opens the result again, neither the setup nor the stored profile without its changes
async function rememberResult(sessionId: string) {
  if (sessionId === resumeSessionId.value) return;
  // Try again can measure anew on a screen the result before was left on
  await backToListen();
  const query: LocationQueryRaw = { ...route.query, resume: sessionId };
  // another device's session this page followed before Try again
  delete query.session;
  await router.replace({ query });
}

// the wizard leaves no history entry of its own, so back from the room correction page never opens it again
async function close() {
  await backToListen();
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
