<template>
  <div class="grid gap-4">
    <div class="grid gap-1">
      <h2 class="text-base font-semibold">
        {{ $t("room_correction.level.title") }}
      </h2>
      <p class="text-sm text-muted-foreground">
        {{ $t("room_correction.level.intro") }}
      </p>
    </div>
    <RcMicStatus
      :session="session"
      :can-stop-capture="canStopCapture"
      @stop-computer="emit('stopComputer')"
    />
    <RcPosture :session="session" />

    <section class="grid gap-3 rounded-lg border p-4">
      <div class="flex items-start gap-3">
        <span
          class="grid size-9 shrink-0 place-items-center rounded-lg"
          :class="TONE_CLASSES[status.tone]"
        >
          <Spinner v-if="status.spins" class="size-5" />
          <component :is="status.icon" v-else class="size-5" />
        </span>
        <!-- phones keep room for the longest text, so the slider stays in place -->
        <div
          class="grid min-w-0 flex-1 content-start gap-0.5 max-sm:min-h-22"
          aria-live="polite"
        >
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
      <div class="flex gap-x-4 gap-y-3 max-sm:flex-col sm:items-center">
        <Button
          v-if="playing"
          variant="outline"
          class="sm:min-w-44"
          @click="send('stop')"
        >
          <Square class="fill-current" />
          {{ $t("room_correction.level.stop") }}
        </Button>
        <Button
          v-else
          :variant="heardGood ? 'outline' : 'default'"
          class="sm:min-w-44"
          :loading="busy && sent === 'start'"
          :disabled="busy || !session.can_start_level"
          @click="send('start')"
        >
          <Play />
          {{
            $t(`room_correction.level.${liveLevel ? "start_again" : "start"}`)
          }}
        </Button>
        <RcTestVolume
          ref="volume"
          class="flex-1"
          :session="session"
          :live="playing"
          @set-volume="(value) => emit('setVolume', value)"
        />
      </div>
      <div class="grid gap-1.5">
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
      <p class="text-sm text-muted-foreground">
        {{ $t("room_correction.level.usual_volume") }}
        {{ $t("room_correction.volume.note") }}
      </p>
      <p v-if="advice" class="flex gap-2 text-sm">
        <Lightbulb class="mt-0.5 size-4 shrink-0 text-warning" />
        {{ advice }}
      </p>
    </section>

    <!-- below the noise, whose controls stay in view on a small laptop this way -->
    <RcCalibration
      v-if="takesCalibration(session)"
      :session="session"
      :run="run"
    />

    <div class="grid gap-1">
      <RcActions>
        <template #start>
          <Button v-if="canGoBack" variant="outline" @click="emit('back')">
            {{ $t("back") }}
          </Button>
          <Button v-else variant="outline" @click="emit('cancel')">
            {{ $t("cancel") }}
          </Button>
        </template>
        <Button
          :loading="busy && sent === 'continue'"
          :disabled="busy || !heardGood || !session.can_measure"
          @click="send('continue')"
        >
          {{ $t("room_correction.level.continue") }}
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
  Lightbulb,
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
import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import {
  takesCalibration,
  volumeAdvice,
} from "@/helpers/room_correction_measuring";
import { $t } from "@/plugins/i18n";
import RcActions from "./RcActions.vue";
import RcCalibration from "./RcCalibration.vue";
import RcMicStatus from "./RcMicStatus.vue";
import RcPosture from "./RcPosture.vue";
import RcTestVolume from "./RcTestVolume.vue";

const props = defineProps<{
  session: RoomCorrectionSession;
  // this client records the session and can stop doing so
  canStopCapture: boolean;
  // the user came from a refused spot to change the volume
  canGoBack: boolean;
  run: SessionRun;
  busy: boolean;
}>();
const emit = defineEmits<{
  start: [];
  stop: [];
  continue: [];
  setVolume: [volume: number];
  stopComputer: [];
  back: [];
  cancel: [];
}>();

type Tone = "neutral" | "warning";
type KnownHint = Exclude<RoomCorrectionLevelHint, "unknown">;
type StatusKey = "idle" | "starting" | "settling" | KnownHint;
type Command = "start" | "stop" | "continue";

interface LevelStatus {
  key: StatusKey;
  icon: Component;
  tone: Tone;
  spins?: boolean;
}

// the meter fills at this signal-to-noise ratio, twice what counts as good
const SNR_FULL_DB = 40;
// the server judges the last second of noise, and the speaker follows a new volume a little later
const SETTLE_SECONDS = 2;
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
// the noise left when the volume last changed, null when no level was heard before that
const changedAt = ref<number | null>(null);
const settled = computed(
  () =>
    changedAt.value === null ||
    (!!liveLevel.value &&
      liveLevel.value.seconds_left <= changedAt.value - SETTLE_SECONDS),
);
// stays once the level was good at this volume, so a level near the limit keeps Continue enabled
const heardGood = ref(false);
watch(
  () => props.session.volume,
  () => {
    heardGood.value = false;
    changedAt.value = liveLevel.value?.seconds_left ?? null;
  },
);
watch(
  liveLevel,
  (current) => {
    if (!current) {
      heardGood.value = false;
      changedAt.value = null;
    } else if (current.hint === "good" && settled.value) {
      heardGood.value = true;
    }
  },
  { immediate: true },
);
// once the noise is off, the level heard before a volume change says nothing about the new one
const shownLevel = computed(() =>
  playing.value || settled.value ? liveLevel.value : null,
);

const offerContinueAnyway = computed(
  () => !!liveLevel.value && !heardGood.value,
);
const advice = computed(() => volumeAdvice(props.session));

const status = computed<LevelStatus>(() => {
  const hint = shownLevel.value?.hint;
  if (hint === "good" && !settled.value) {
    return { key: "settling", icon: Volume2, tone: "neutral", spins: true };
  }
  if (hint && hint !== "unknown") return { key: hint, ...HINTS[hint] };
  return playing.value
    ? { key: "starting", icon: Volume2, tone: "neutral", spins: true }
    : { key: "idle", icon: Volume2, tone: "neutral" };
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
  shownLevel.value
    ? $t("room_correction.level.snr", {
        value: Math.round(shownLevel.value.snr_db),
      })
    : "",
);
const snrPercent = computed(() => {
  const snr = shownLevel.value?.snr_db ?? 0;
  return Math.min(100, Math.max(0, (snr / SNR_FULL_DB) * 100));
});

const sent = ref<Command | null>(null);

// the volume the user just released goes out first, so the command plays at it
function send(command: Command) {
  sent.value = command;
  volume.value?.flush();
  if (command === "start") emit("start");
  else if (command === "stop") emit("stop");
  else emit("continue");
}
</script>
