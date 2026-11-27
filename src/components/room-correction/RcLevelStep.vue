<template>
  <div class="grid gap-6">
    <div class="grid gap-1">
      <h2 class="text-base font-semibold">
        {{ $t("room_correction.level.title") }}
      </h2>
      <p class="text-sm text-muted-foreground">
        {{ $t("room_correction.level.intro") }}
      </p>
    </div>
    <RcMicStatus :session="session" />
    <Button
      v-if="canStopCapture"
      variant="outline"
      size="sm"
      class="justify-self-start"
      @click="emit('stopComputer')"
    >
      {{ $t("room_correction.mic.use_another") }}
    </Button>
    <RcPosture :session="session" />

    <section class="grid gap-4 rounded-lg border p-4">
      <div class="flex items-start gap-3">
        <span
          class="grid size-9 shrink-0 place-items-center rounded-lg"
          :class="TONE_CLASSES[status.tone]"
        >
          <Spinner v-if="status.key === 'starting'" class="size-5" />
          <component :is="status.icon" v-else class="size-5" />
        </span>
        <div class="grid min-w-0 flex-1 gap-0.5" aria-live="polite">
          <p class="font-medium">
            {{ $t(`room_correction.level.status.${status.key}.title`) }}
          </p>
          <p class="text-sm text-muted-foreground">
            {{ $t(`room_correction.level.status.${status.key}.text`) }}
          </p>
        </div>
        <span
          v-if="noiseText"
          class="shrink-0 text-sm text-muted-foreground tabular-nums"
        >
          {{ noiseText }}
        </span>
      </div>
      <div v-if="liveLevel" class="grid gap-1.5">
        <div
          class="flex items-center justify-between gap-3 text-xs text-muted-foreground"
        >
          <span class="truncate">{{ $t("room_correction.level.meter") }}</span>
          <span class="shrink-0 tabular-nums">{{ snrText }}</span>
        </div>
        <Progress
          :model-value="snrPercent"
          class="h-1.5"
          :class="{ 'opacity-50': !playing }"
          :aria-label="$t('room_correction.level.meter')"
          :get-value-label="() => snrText"
        />
      </div>
    </section>

    <RcTestVolume
      ref="volume"
      :session="session"
      :live="playing"
      @set-volume="(value) => emit('setVolume', value)"
    />
    <p class="text-sm text-muted-foreground">
      {{ $t("room_correction.level.usual_volume") }}
    </p>

    <div class="grid gap-1">
      <RcActions>
        <template #start>
          <Button variant="outline" @click="emit('cancel')">
            {{ $t("cancel") }}
          </Button>
        </template>
        <Button
          v-if="heardGood"
          :loading="busy"
          :disabled="!session.can_measure"
          @click="send('continue')"
        >
          {{ $t("room_correction.level.continue") }}
        </Button>
        <Button v-else-if="playing" variant="outline" @click="send('stop')">
          <Square class="fill-current" />
          {{ $t("room_correction.level.stop") }}
        </Button>
        <Button
          v-else
          :loading="busy"
          :disabled="!session.can_start_level"
          @click="send('start')"
        >
          <Play />
          {{
            $t(`room_correction.level.${liveLevel ? "start_again" : "start"}`)
          }}
        </Button>
      </RcActions>
      <Button
        variant="link"
        size="sm"
        class="justify-self-center font-normal text-muted-foreground hover:text-foreground"
        :class="{ invisible: !offerContinueAnyway }"
        :disabled="busy || !session.can_measure"
        @click="send('continue')"
      >
        {{ $t("room_correction.continue_anyway") }}
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch, type Component } from "vue";
import {
  CircleAlert,
  CircleCheck,
  Play,
  Square,
  Volume1,
  Volume2,
  VolumeX,
} from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type {
  RoomCorrectionLevelHint,
  RoomCorrectionSession,
} from "@/composables/room-correction/types";
import { $t } from "@/plugins/i18n";
import RcActions from "./RcActions.vue";
import RcMicStatus from "./RcMicStatus.vue";
import RcPosture from "./RcPosture.vue";
import RcTestVolume from "./RcTestVolume.vue";

const props = defineProps<{
  session: RoomCorrectionSession;
  // this client records the session and can stop doing so
  canStopCapture: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  start: [];
  stop: [];
  continue: [];
  setVolume: [volume: number];
  stopComputer: [];
  cancel: [];
}>();

type Tone = "neutral" | "warning";
type KnownHint = Exclude<RoomCorrectionLevelHint, "unknown">;
type StatusKey = "idle" | "starting" | KnownHint;

// the meter fills at this signal-to-noise ratio, twice what counts as good
const SNR_FULL_DB = 40;
const TONE_CLASSES: Record<Tone, string> = {
  neutral: "bg-primary/10 text-primary",
  warning: "bg-warning/15 text-warning",
};
const HINTS: Record<KnownHint, { icon: Component; tone: Tone }> = {
  not_heard: { icon: VolumeX, tone: "warning" },
  too_quiet: { icon: Volume1, tone: "neutral" },
  good: { icon: CircleCheck, tone: "neutral" },
  too_loud: { icon: CircleAlert, tone: "warning" },
};

const volume = useTemplateRef("volume");
const playing = computed(() => props.session.state === "level");
const liveLevel = computed(() => props.session.live_level);
// stays once the level was good, so a level near the limit keeps the button in place
const heardGood = ref(false);
watch(
  liveLevel,
  (current) => {
    if (!current) heardGood.value = false;
    else if (current.hint === "good") heardGood.value = true;
  },
  { immediate: true },
);

const offerContinueAnyway = computed(
  () => !!liveLevel.value && !heardGood.value,
);

const status = computed<{ key: StatusKey; icon: Component; tone: Tone }>(() => {
  const hint = liveLevel.value?.hint;
  if (hint && hint !== "unknown") return { key: hint, ...HINTS[hint] };
  if (playing.value) return { key: "starting", icon: Volume2, tone: "neutral" };
  return { key: "idle", icon: Volume2, tone: "neutral" };
});

const noiseText = computed(() => {
  const current = liveLevel.value;
  if (!current) return null;
  return playing.value
    ? $t("room_correction.level.seconds_left", {
        seconds: current.seconds_left,
      })
    : $t("room_correction.level.noise_off");
});

const snrText = computed(() =>
  $t("room_correction.level.snr", {
    value: Math.round(liveLevel.value?.snr_db ?? 0),
  }),
);
const snrPercent = computed(() => {
  const snr = liveLevel.value?.snr_db ?? 0;
  return Math.min(100, Math.max(0, (snr / SNR_FULL_DB) * 100));
});

// the volume the user just released goes out first, so the command plays at it
function send(command: "start" | "stop" | "continue") {
  volume.value?.flush();
  if (command === "start") emit("start");
  else if (command === "stop") emit("stop");
  else emit("continue");
}
</script>
