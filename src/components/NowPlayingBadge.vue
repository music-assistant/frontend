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
  <div v-if="showIcon" :style="iconStyle" class="now-playing-icon">
    <div
      v-for="stillHeight in STILL_BAR_HEIGHTS"
      :key="stillHeight"
      :class="['bar', REDUCED_MOTION_CLASSES, stillHeight]"
    ></div>
  </div>
</template>

<script setup lang="ts">
import { CSSProperties } from "vue";

export interface Props {
  showBadge?: boolean;
  showIcon?: boolean;
  badgeStyle?: string | CSSProperties | Array<string | CSSProperties>;
  iconStyle?: string | CSSProperties | Array<string | CSSProperties>;
}

const props = withDefaults(defineProps<Props>(), {
  showBadge: true,
  showIcon: true,
  badgeStyle: "",
  iconStyle: "",
});

const REDUCED_MOTION_CLASSES =
  "motion-reduce:animate-none motion-reduce:will-change-auto";
// uneven, so the still icon still reads as playing; transform, as `scale-y-*`
// would multiply with the base scaleY
const STILL_BAR_HEIGHTS = [
  "motion-reduce:[transform:scaleY(0.5)]",
  "motion-reduce:[transform:scaleY(1)]",
  "motion-reduce:[transform:scaleY(0.75)]",
  "motion-reduce:[transform:scaleY(0.35)]",
];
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
  transform: scaleY(0.25);
  animation: eq 1s infinite ease-in-out;
  will-change: transform;
}

.now-playing-icon .bar:nth-child(1) {
  animation-delay: 0s;
}
.now-playing-icon .bar:nth-child(2) {
  animation-delay: 0.2s;
}
.now-playing-icon .bar:nth-child(3) {
  animation-delay: 0.4s;
}
.now-playing-icon .bar:nth-child(4) {
  animation-delay: 0.6s;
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
