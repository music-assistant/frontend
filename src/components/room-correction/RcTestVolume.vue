<template>
  <div v-if="session.can_set_volume" class="grid gap-3 rounded-lg border p-4">
    <div class="flex items-center justify-between gap-3 text-sm">
      <span class="flex items-center gap-2 font-medium">
        <Volume1 class="size-4 text-muted-foreground" />
        {{ $t("room_correction.volume.label") }}
      </span>
      <span class="text-muted-foreground tabular-nums">{{ volume }}</span>
    </div>
    <div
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
    <p class="text-sm text-muted-foreground">
      {{ $t("room_correction.volume.note") }}
    </p>
    <p v-if="advice" class="flex gap-2 text-sm">
      <Lightbulb class="mt-0.5 size-4 shrink-0 text-warning" />
      {{ advice }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useThrottleFn } from "@vueuse/core";
import { Lightbulb, Volume1 } from "@lucide/vue";
import { Slider } from "@/components/ui/slider";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { volumeAdvice } from "@/helpers/room_correction_measuring";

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
let pending: { value: number; timer: ReturnType<typeof setTimeout> } | null =
  null;
watch(
  () => props.session.volume,
  (updated) => {
    if (!dragging) volume.value = updated;
  },
);

const advice = computed(() => volumeAdvice(props.session));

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

function update(value: number[] | undefined) {
  if (!value || trackPressed.value) return;
  dragging = true;
  volume.value = value[0];
  if (props.live) void sendLive(value[0]);
}

// arrow keys commit on every step, so a run of them sends only the last
function commit(value: number[]) {
  if (pending) clearTimeout(pending.timer);
  pending = { value: value[0], timer: setTimeout(flush, COMMIT_DELAY_MS) };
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
