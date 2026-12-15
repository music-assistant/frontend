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
    <div class="bar"></div>
    <div class="bar"></div>
    <div class="bar"></div>
    <div class="bar"></div>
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

/* Freeze the bars at uneven heights so the icon still reads as playing */
@media (prefers-reduced-motion: reduce) {
  .now-playing-icon .bar {
    animation: none;
    will-change: auto;
  }
  .now-playing-icon .bar:nth-child(1) {
    transform: scaleY(0.5);
  }
  .now-playing-icon .bar:nth-child(2) {
    transform: scaleY(1);
  }
  .now-playing-icon .bar:nth-child(3) {
    transform: scaleY(0.75);
  }
  .now-playing-icon .bar:nth-child(4) {
    transform: scaleY(0.35);
  }
}
</style>
