<template>
  <div
    class="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    :class="{ 'stage--still': still }"
    aria-hidden="true"
  >
    <Transition name="stage-art">
      <div
        v-if="image"
        :key="image"
        class="stage-art absolute inset-0 bg-cover bg-center"
        :style="{ backgroundImage: `url(${image})` }"
      ></div>
    </Transition>
    <div
      v-if="wash"
      class="stage-wash absolute"
      :style="{ backgroundImage: wash }"
    ></div>
    <div class="stage-shade absolute inset-0"></div>
  </div>
</template>

<script setup lang="ts">
import { useUserPreferences } from "@/composables/userPreferences";
import { PlaybackState, type MediaItemPalette } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import Color from "color";
import { computed } from "vue";

interface Props {
  image: string;
  palette?: MediaItemPalette | null;
}

const props = withDefaults(defineProps<Props>(), {
  palette: null,
});

const { getPreference } = useUserPreferences();
const motion = getPreference<boolean>("lyrics_ambient_motion", true);
// The field is decoration; it stops when the music does instead of animating
// a blurred full-screen layer for a paused player.
const playing = computed(
  () => store.activePlayerQueue?.state === PlaybackState.PLAYING,
);
const still = computed(() => !motion.value || !playing.value);

const rgba = (color: ReturnType<typeof Color>, alpha: number) =>
  color.alpha(alpha).string();

// Sonora folds five colours sampled off the cover into a field of slow pools.
// The server already resolves the cover's primary and accent for the player,
// so the field expands those into the light, dark and neighbouring shades the
// shader would otherwise take from the artwork itself.
const wash = computed(() => {
  const primary = props.palette?.primary;
  const accent = props.palette?.accent;
  if (!primary && !accent) return undefined;
  const base = Color.rgb(...(primary ?? accent!));
  const second = accent ? Color.rgb(...accent) : base.rotate(24);
  const tints = [
    base,
    base.lighten(0.16),
    base.darken(0.14),
    second,
    second.rotate(18),
  ];
  const placements = [
    "60% 65% at 22% 20%",
    "58% 62% at 78% 30%",
    "64% 72% at 28% 78%",
    "60% 68% at 80% 76%",
    "70% 60% at 50% 50%",
  ];
  const alphas = [0.4, 0.34, 0.3, 0.36, 0.26];
  return tints
    .map(
      (tint, index) =>
        `radial-gradient(${placements[index]}, ${rgba(tint, alphas[index])} 0%, transparent 72%)`,
    )
    .join(", ");
});
</script>

<style scoped>
/* A heavily blurred copy of the cover, scaled up so the blur bleeds artwork
   instead of the page behind it. The slow drift keeps the field moving without
   ever pulling focus from the words. */
.stage-art {
  filter: blur(104px) saturate(0.95) brightness(0.6);
  transform: scale(1.24);
  animation: stage-drift 56s ease-in-out infinite alternate;
  will-change: transform;
}

/* A new cover fades in over the one it replaces; both layers are absolutely
   positioned, so they crossfade. */
.stage-art-enter-active,
.stage-art-leave-active {
  transition: opacity 800ms ease;
}
.stage-art-enter-from,
.stage-art-leave-to {
  opacity: 0;
}

/* The colour pools drift and turn against the art at their own pace, so the
   field never reads as one still picture. */
.stage-wash {
  inset: -25%;
  filter: blur(64px);
  mix-blend-mode: screen;
  opacity: 0.28;
  animation: stage-flow 72s ease-in-out infinite alternate;
  will-change: transform;
}

/* Vignette and a soft ceiling, so a bright cover cannot wash out the words. */
.stage-shade {
  background:
    radial-gradient(
      ellipse at 50% 42%,
      rgba(0, 0, 0, 0.22) 0%,
      rgba(0, 0, 0, 0.62) 100%
    ),
    linear-gradient(
      to bottom,
      rgba(0, 0, 0, 0.32) 0%,
      rgba(0, 0, 0, 0.1) 38%,
      rgba(0, 0, 0, 0.45) 100%
    );
}

@media (prefers-reduced-motion: reduce) {
  .stage-art-enter-active,
  .stage-art-leave-active {
    transition: none;
  }
}

@keyframes stage-drift {
  from {
    transform: scale(1.18) translate3d(-1.5%, 1%, 0);
  }
  to {
    transform: scale(1.26) translate3d(1.5%, -1%, 0);
  }
}

@keyframes stage-flow {
  from {
    transform: rotate(-4deg) scale(1.08);
  }
  to {
    transform: rotate(5deg) scale(1.2);
  }
}

@media (prefers-reduced-motion: reduce) {
  .stage-art,
  .stage-wash {
    animation: none;
  }
}

.stage--still .stage-art,
.stage--still .stage-wash {
  animation: none;
}
</style>
