<template>
  <!-- lifts the player off the content by blurring what scrolls under it,
       fading out towards the top so there is no hard edge -->
  <div v-if="store.mobileLayout" class="player-scrim"></div>

  <!-- bottom navigation for mobile layout -->
  <BottomNavigation v-if="store.mobileLayout" />

  <!-- the popouts find the top edge of the desktop bar to hang above by its id -->
  <footer
    :id="store.mobileLayout ? undefined : 'player-bar'"
    ref="playerBar"
    class="text-foreground fixed left-0 flex flex-col items-center"
    :class="
      store.mobileLayout
        ? 'mediacontrols-player-float'
        : 'mediacontrols-player-default'
    "
    :style="{
      bottom: store.mobileLayout
        ? 'var(--mobile-navigation-height)'
        : 'var(--device-inset-bottom)',
    }"
  >
    <Player :use-floating-player="store.mobileLayout" />
  </footer>
</template>

<script setup lang="ts">
import BottomNavigation from "@/components/navigation/BottomNavigation.vue";
import { store } from "@/plugins/store";
import { useElementSize } from "@vueuse/core";
import { onBeforeUnmount, onMounted, ref, watchEffect } from "vue";
import Player from "./PlayerOSD/Player.vue";

const OVERLAY_HEIGHT_PROPERTY = "--player-bar-overlay-height";
const OVERLAY_MARKER_ATTRIBUTE = "data-player-bar-overlay";
const MARKER_ATTRIBUTE = "data-player-bar";
const HEIGHT_PROPERTY = "--player-bar-measured-height";

const playerBar = ref<HTMLElement>();
const { height: playerBarHeight } = useElementSize(playerBar, undefined, {
  box: "border-box",
});

// the toasts read this marker to float above the bar while it is on screen
onMounted(() => document.documentElement.setAttribute(MARKER_ATTRIBUTE, ""));
onBeforeUnmount(() =>
  document.documentElement.removeAttribute(MARKER_ATTRIBUTE),
);

// View.vue ends the page above the desktop bar, which gets higher with a larger
// browser font size
watchEffect(() =>
  document.documentElement.style.setProperty(
    HEIGHT_PROPERTY,
    `${playerBarHeight.value}px`,
  ),
);
onBeforeUnmount(() =>
  document.documentElement.style.removeProperty(HEIGHT_PROPERTY),
);

// on mobile the player bar floats on top of the player bar popouts, which read
// this marker and height to keep their content clear of it
watchEffect(() => {
  if (!store.mobileLayout) {
    clearOverlay();
    return;
  }

  document.documentElement.style.setProperty(
    OVERLAY_HEIGHT_PROPERTY,
    `${Math.ceil(playerBarHeight.value)}px`,
  );
  document.documentElement.setAttribute(OVERLAY_MARKER_ATTRIBUTE, "");
});

// the popouts outlive the player bar in frameless mode, so they must not keep
// reserving room for a bar that is no longer there
onBeforeUnmount(clearOverlay);

function clearOverlay() {
  document.documentElement.style.removeProperty(OVERLAY_HEIGHT_PROPERTY);
  document.documentElement.removeAttribute(OVERLAY_MARKER_ATTRIBUTE);
}
</script>

<style>
.mediacontrols-player-float {
  z-index: 2001;
  /* the card's inset carries the dock's rim, so the surface shows the same
     sliver down both sides as it does above. The vertical margins are omitted:
     the bar is fixed and anchored by its bottom, so they would not move it. */
  margin: 0 calc(var(--mobile-player-inset-x) + var(--device-inset-right)) 0
    calc(var(--mobile-player-inset-x) + var(--device-inset-left));
  width: calc(
    100% - 2 * var(--mobile-player-inset-x) - var(--device-inset-right) -
      var(--device-inset-left)
  );
  border-radius: 16px;
}

.mediacontrols-player-default {
  z-index: 1000;
  width: 100%;
  padding-right: var(--device-inset-right);
  padding-left: var(--device-inset-left);
  /* at a fractional zoom the rows inside leave part of a pixel open, which the
     page would shine through */
  background-color: var(--player-bar-background);
}

.player-scrim {
  position: fixed;
  bottom: 0;
  width: 100%;
  height: var(--mobile-player-scrim-height);
  /* it only exists to soften what is behind it, so it never takes a tap */
  pointer-events: none;
  z-index: 999;
  /* must stay unprefixed: the minifier keeps only the last of a hand-written
     pair, and -webkit-backdrop-filter alone is dead in Chromium */
  backdrop-filter: blur(14px);
  /* the mask is what makes the blur ramp up towards the player instead of
     ending on a visible line */
  mask-image: linear-gradient(
    to top,
    #000 0%,
    #000 35%,
    rgba(0, 0, 0, 0.55) 65%,
    transparent 100%
  );
}
</style>
