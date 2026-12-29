<template>
  <!-- opaque, as the fullscreen player colours the root behind it; no stacking
       context, as the player bar competes with the popouts in body -->
  <div class="bg-background text-foreground">
    <!-- a single view across both modes, so toggling fullscreen swaps the
         chrome without tearing down the view behind it -->
    <MainView />
    <Footer v-if="!store.frameless" />
  </div>
  <reload-prompt />
  <SetupPausedBanner v-if="!store.frameless" />
  <RcMinimizedBar v-if="minimizedSession && !store.frameless" />
</template>

<script lang="ts" setup>
import MainView from "./View.vue";
import Footer from "./Footer.vue";
import ReloadPrompt from "./ReloadPrompt.vue";
import SetupPausedBanner from "@/components/onboarding/SetupPausedBanner.vue";
import { minimizedSession } from "@/composables/room-correction/useMinimizedSession";
import { usePlayPauseShortcut } from "@/composables/usePlayPauseShortcut";
import { store } from "@/plugins/store";
import { computed, defineAsyncComponent, watch } from "vue";
import api from "@/plugins/api";
import { isSelectablePlayer } from "@/helpers/players";
import { useRoute } from "vue-router";

// the bar loads once a comparison is minimized, which few sessions ever do
const RcMinimizedBar = defineAsyncComponent(
  () => import("@/components/room-correction/RcMinimizedBar.vue"),
);

const route = useRoute();

usePlayPauseShortcut();

// the usable player a ?player= link names
const linkedPlayerId = computed(() => {
  const linkedPlayer = route.query.player;
  if (!linkedPlayer) return undefined;
  const linkedPlayerString = linkedPlayer.toString().toLowerCase();
  // linkedPlayer can be either player id (also one it had before a merge) or player name
  return Object.values(api.players).find((p) => {
    return (
      (p.player_id.toLowerCase() === linkedPlayerString ||
        p.legacy_ids.some((id) => id.toLowerCase() === linkedPlayerString) ||
        p.name.toLowerCase() === linkedPlayerString) &&
      isSelectablePlayer(p)
    );
  })?.player_id;
});
watch(
  // make sure it's retriggered when players array is populated, and when the
  // linked player becomes usable or another player takes over the linked id
  [
    () => route.query.player,
    linkedPlayerId,
    () => Object.keys(api.players).length,
  ],
  ([, playerId]) => {
    if (playerId) store.activePlayerId = playerId;
  },
  { immediate: true },
);
watch(
  () => route.query.showFullscreenPlayer,
  (showFullscreenPlayer) => {
    store.showFullscreenPlayer = !!showFullscreenPlayer;
  },
  { immediate: true },
);
watch(
  () => route.query.frameless,
  (frameless) => {
    if (frameless !== undefined) {
      store.frameless = true;
    }
  },
  { immediate: true },
);
</script>
