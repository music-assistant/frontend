<template>
  <!-- Now playing badge -->
  <span
    v-if="showBadge"
    :style="badgeStyle"
    class="now-playing-badge"
    :aria-label="$t('now_playing')"
  >
    {{ $t("now_playing") }}
  </span>
  <!-- Now playing icon -->
  <div
    v-if="showIcon"
    :style="iconStyle"
    :class="['now-playing-icon', { animated }]"
  >
    <div v-for="bar in 4" :key="bar" class="bar"></div>
  </div>
</template>

<script setup lang="ts">
import { CSSProperties } from "vue";

export interface Props {
  showBadge?: boolean;
  showIcon?: boolean;
  // Let the bars of the icon move, unless the user asked for reduced motion.
  animated?: boolean;
  badgeStyle?: string | CSSProperties | Array<string | CSSProperties>;
  iconStyle?: string | CSSProperties | Array<string | CSSProperties>;
}

const props = withDefaults(defineProps<Props>(), {
  showBadge: true,
  showIcon: true,
  animated: false,
  badgeStyle: "",
  iconStyle: "",
});
</script>

<style>
.now-playing-badge {
  background: rgb(var(--v-theme-primary));
  color: #fff;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.55rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.is-playing {
  font-weight: 600;
}

.now-playing-icon {
  display: flex;
  gap: 2px;
  margin-left: 6px;
  margin-right: 6px;
  align-items: flex-end;
  height: 16px;
}

.now-playing-icon .bar {
  width: 3px;
  height: 16px;
  background: rgb(var(--v-theme-primary));
  transform-origin: bottom;
}

/* uneven heights, so the still icon reads as playing too */
.now-playing-icon .bar:nth-child(1) {
  transform: scaleY(0.5);
  animation-delay: 0s;
}
.now-playing-icon .bar:nth-child(2) {
  transform: scaleY(1);
  animation-delay: 0.2s;
}
.now-playing-icon .bar:nth-child(3) {
  transform: scaleY(0.75);
  animation-delay: 0.4s;
}
.now-playing-icon .bar:nth-child(4) {
  transform: scaleY(0.35);
  animation-delay: 0.6s;
}

@media (prefers-reduced-motion: no-preference) {
  .now-playing-icon.animated .bar {
    animation-name: eq;
    animation-duration: 1s;
    animation-iteration-count: infinite;
    animation-timing-function: ease-in-out;
    will-change: transform;
  }
}

@keyframes eq {
  0%,
  100% {
    transform: scaleY(0.25);
  }
  50% {
    transform: scaleY(1);
  }
}
</style>
