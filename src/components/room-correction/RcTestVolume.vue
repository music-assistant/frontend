<template>
  <!-- phones put the slider below its label, over the full width -->
  <div
    v-if="session.can_set_volume"
    class="flex items-center gap-3 text-sm max-sm:flex-wrap"
  >
    <span class="font-medium max-sm:flex-1">
      {{ $t("room_correction.volume.label") }}
    </span>
    <div
      class="flex-1 max-sm:order-last max-sm:basis-full"
      @keydown.capture="pressKey"
      @keydown="keyFrom = null"
      @pointerdown.capture="pressTrack"
      @pointerup="releaseTrack"
      @pointercancel="trackPressed = false"
    >
      <Slider
        :model-value="[volume]"
        :min="1"
        :max="MAX_VOLUME"
        :step="STEP"
        :thumb-label="$t('room_correction.volume.label')"
        @update:model-value="update"
        @value-commit="commit"
      />
    </div>
    <span class="w-7 text-right text-muted-foreground tabular-nums">
      {{ volume }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { useThrottleFn } from "@vueuse/core";
import { Slider } from "@/components/ui/slider";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";

const props = defineProps<{
  session: RoomCorrectionSession;
  // the speaker plays the test noise, so the volume follows the slider
  live?: boolean;
}>();
const emit = defineEmits<{ setVolume: [volume: number] }>();

const STEP = 1;
const MAX_VOLUME = 100;
const COMMIT_DELAY_MS = 400;
const LIVE_INTERVAL_MS = 250;

const volume = ref(props.session.volume);
// the session reports each volume sent while dragging, which would pull the thumb back
let dragging = false;
// a tap on the track steps toward it, so a stray tap never turns the noise up by much
const trackPressed = ref(false);
// the volume before a key press while the noise plays
let keyFrom: number | null = null;
let pending: { value: number; timer: ReturnType<typeof setTimeout> } | null =
  null;
watch(
  () => props.session.volume,
  (updated) => {
    if (!dragging) volume.value = updated;
  },
);

const sendLive = useThrottleFn(
  (value: number) => emit("setVolume", value),
  LIVE_INTERVAL_MS,
  true,
);

function pressTrack(event: PointerEvent) {
  const onThumb =
    event.target instanceof Element &&
    event.target.closest('[data-slot="slider-thumb"]');
  trackPressed.value = !onThumb;
}

function releaseTrack(event: PointerEvent) {
  if (!trackPressed.value) return;
  trackPressed.value = false;
  const thumb = (event.currentTarget as Element).querySelector(
    '[data-slot="slider-thumb"]',
  );
  if (!thumb) return;
  const { left, width } = thumb.getBoundingClientRect();
  const direction = event.clientX > left + width / 2 ? 1 : -1;
  const next = Math.min(
    MAX_VOLUME,
    Math.max(1, volume.value + direction * STEP),
  );
  if (next === volume.value) return;
  volume.value = next;
  emit("setVolume", next);
}

function pressKey() {
  keyFrom = props.live ? volume.value : null;
}

// End, Page Up or Shift with an arrow would turn the noise up by more than a tap may
function capKey(value: number) {
  return keyFrom === null ? value : Math.min(value, keyFrom + STEP);
}

function update(value: number[] | undefined) {
  if (!value || trackPressed.value) return;
  dragging = true;
  volume.value = capKey(value[0]);
  if (props.live) void sendLive(volume.value);
}

// arrow keys commit on every step, so a run of them sends only the last
function commit(value: number[]) {
  if (pending) clearTimeout(pending.timer);
  pending = {
    value: capKey(value[0]),
    timer: setTimeout(flush, COMMIT_DELAY_MS),
  };
}

/** Sends a released volume that still waits, so the next command plays at it. */
function flush() {
  if (!pending) return;
  clearTimeout(pending.timer);
  const { value } = pending;
  pending = null;
  dragging = false;
  if (value !== props.session.volume) emit("setVolume", value);
}

onBeforeUnmount(flush);
defineExpose({ flush });
</script>
