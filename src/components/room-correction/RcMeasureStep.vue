<template>
  <div class="grid gap-6">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div v-if="session.state !== 'computing'" class="grid gap-0.5">
        <h2 class="text-base font-semibold">
          {{ $t("room_correction.measure.spot", { current: currentSpot }) }}
        </h2>
        <p v-if="!room" class="text-sm text-muted-foreground">
          {{
            $t("room_correction.measure.recommended", {
              count: session.spots_recommended,
            })
          }}
        </p>
        <p v-if="measurementLeft" class="text-sm text-muted-foreground">
          {{ measurementLeft }}
        </p>
      </div>
      <RcSpotDots :session="session" class="ml-auto" />
    </div>

    <section
      v-if="session.state === 'computing' && session.progress"
      class="grid gap-4 rounded-lg border p-4"
    >
      <h3 class="font-medium">{{ $t("room_correction.measure.computing") }}</h3>
      <RcProgress :progress="session.progress" />
    </section>
    <RcStatusPanel
      v-else-if="session.state === 'computing'"
      tone="busy"
      :title="$t('room_correction.measure.computing')"
    />

    <template v-else>
      <div class="flex gap-3 rounded-lg border bg-muted/40 p-4">
        <span
          class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
        >
          <Move class="size-5" />
        </span>
        <div class="grid gap-1" aria-live="polite">
          <p
            v-if="session.state === 'spot_done' && doneSpot"
            class="text-sm text-muted-foreground"
          >
            {{ $t(spotDoneKey, { index: doneSpot }) }}
          </p>
          <p v-if="hint" class="font-medium">{{ hint }}</p>
        </div>
      </div>

      <div v-if="sweeping" class="grid gap-3">
        <RcSweepRows :session="session" />
        <p v-if="levelCheckSpeaker" class="text-sm" aria-live="polite">
          {{
            $t("room_correction.measure.level_check", {
              speaker: levelCheckSpeaker,
            })
          }}
        </p>
        <p class="text-sm text-muted-foreground" aria-live="polite">
          {{ $t("room_correction.measure.keep_still") }}
        </p>
        <p v-if="recordingLeft" class="text-sm text-muted-foreground">
          {{ recordingLeft }}
        </p>
        <p class="text-sm text-muted-foreground">
          {{ $t("room_correction.measure.pilot_note") }}
        </p>
      </div>

      <RcLevelMeter v-if="level !== null" :dbfs="level" />
    </template>

    <RcIssueAlerts :issues="shownIssues" :session="session" />
    <Button
      v-if="unsteadySpot !== null"
      variant="outline"
      class="justify-self-start"
      :disabled="busy"
      @click="emit('measureAgain', unsteadySpot)"
    >
      <RotateCcw />
      {{
        $t("room_correction.measure.measure_again", { index: unsteadySpot + 1 })
      }}
    </Button>
    <p v-if="session.can_continue_anyway" class="text-sm text-muted-foreground">
      {{ $t("room_correction.measure.continue_anyway_note") }}
    </p>

    <p
      v-if="room"
      class="text-sm text-muted-foreground"
      :class="{ invisible: !bassOnly }"
      :aria-hidden="!bassOnly"
    >
      {{
        $t("room_correction.measure.bass_only", {
          count: session.spots_recommended,
        })
      }}
    </p>

    <RcMeasureActions
      :session="session"
      :needs-repeat="needsRepeat"
      :busy="busy"
      @measure="emit('measure')"
      @change-volume="emit('changeVolume')"
      @skip="emit('skip')"
      @continue-anyway="emit('continueAnyway')"
      @finish="emit('finish')"
      @stop="emit('stop')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Move, RotateCcw } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { textOr } from "@/helpers/room_correction";
import {
  captureLevel,
  micSuffix,
  speakerName,
  timeLeftText,
} from "@/helpers/room_correction_measuring";
import RcIssueAlerts from "./RcIssueAlerts.vue";
import RcLevelMeter from "./RcLevelMeter.vue";
import RcMeasureActions from "./RcMeasureActions.vue";
import RcProgress from "./RcProgress.vue";
import RcSpotDots from "./RcSpotDots.vue";
import RcStatusPanel from "./RcStatusPanel.vue";
import RcSweepRows from "./RcSweepRows.vue";

const props = defineProps<{
  session: RoomCorrectionSession;
  busy: boolean;
}>();
const emit = defineEmits<{
  measure: [];
  changeVolume: [];
  skip: [];
  measureAgain: [index: number];
  continueAnyway: [];
  finish: [];
  stop: [];
}>();

// advice that shows even on a kept spot, unlike the other notes there
const KEPT_SPOT_ADVICE: ReadonlySet<string> = new Set([
  "phone_unsteady",
  "speaker_limiter",
  "level_dependent",
  "speaker_changed",
  "speaker_rate_unsteady",
]);

const level = computed(() => captureLevel(props.session));
const sweeping = computed(() => props.session.state === "measuring");
const room = computed(() => props.session.mode === "room");
const bassOnly = computed(
  () =>
    props.session.spots.filter((spot) => spot.status === "ok").length <
    props.session.spots_recommended,
);
// only the seat is held differently with a microphone on a stand
const hint = computed(() => {
  const { spot_hint: spotHint, state } = props.session;
  // the first line already says where to measure a spot again
  if (state === "spot_done" && spotHint === "room_other" && again.value) {
    return null;
  }
  const key =
    spotHint === "seat"
      ? room.value
        ? "room_first"
        : `seat${micSuffix(props.session)}`
      : spotHint;
  return textOr(
    `room_correction.measure.hints.${key}`,
    "room_correction.measure.hints.unknown",
  );
});
const measurementLeft = computed(() =>
  props.session.measurement_seconds_left
    ? timeLeftText(props.session.measurement_seconds_left)
    : null,
);
const recordingLeft = computed(() =>
  timeLeftText(props.session.progress?.step_seconds_left ?? null),
);
const waiting = computed(
  () => props.session.state === "ready" || props.session.state === "spot_done",
);

// spots count from 0 on the wire and from 1 on screen
const currentSpot = computed(() =>
  Math.min(props.session.next_spot + 1, props.session.spots_max),
);
// the spot to measure now, when it was measured before
const again = computed(() =>
  props.session.spots.find((spot) => spot.index === props.session.next_spot),
);
const needsRepeat = computed(() => again.value?.status === "repeat");
const doneSpot = computed(() => {
  if (again.value) return props.session.next_spot + 1;
  const last = props.session.spots.at(-1);
  return last ? last.index + 1 : null;
});
const spotDoneKey = computed(() => {
  if (needsRepeat.value) {
    // the same spot note asks to move, so this text must not ask to stay
    const sameSpot = props.session.issues.some(
      (issue) => issue.code === "same_spot",
    );
    // the check ends in the background, maybe after the user moved on
    const moved = props.session.spots.at(-1)?.index !== props.session.next_spot;
    let key = "spot_repeat";
    if (sameSpot) key = "spot_try_again";
    else if (moved) key = "spot_go_back";
    return `room_correction.measure.${key}`;
  }
  if (again.value) return "room_correction.measure.spot_redo";
  const leftOut = props.session.spots.at(-1)?.status === "failed";
  if (leftOut) return "room_correction.measure.spot_left_out";
  return `room_correction.measure.${room.value ? "spot_done_room" : "spot_done"}`;
});

// a note on a kept spot needs no action, so only the microphone check's notes show
const shownIssues = computed(() =>
  props.session.spots.length === 0
    ? props.session.issues
    : props.session.issues.filter(
        (issue) =>
          issue.severity !== "info" ||
          KEPT_SPOT_ADVICE.has(issue.code) ||
          issue.cause === "weak_speaker",
      ),
);

// the last spot, kept although the microphone moved, until it is the one to measure
const unsteadySpot = computed(() => {
  const last = props.session.spots.at(-1);
  const unsteady =
    waiting.value &&
    last?.status === "ok" &&
    last.index !== props.session.next_spot &&
    last.issues.some((issue) => issue.code === "phone_unsteady") &&
    !props.session.spots.some((item) => item.status === "repeat");
  return unsteady ? last.index : null;
});

const levelCheckSpeaker = computed(() => {
  const { sweep, state } = props.session;
  return state === "measuring" && sweep?.level_check
    ? speakerName(sweep.channel)
    : null;
});
</script>
