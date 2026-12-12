<template>
  <Card class="gap-4">
    <!-- One ask at a time, and it is what the user is waiting on, so it is what
         gets announced when it changes. -->
    <CardHeader
      ref="header"
      role="status"
      aria-live="polite"
      tabindex="-1"
      class="outline-none"
    >
      <CardTitle>{{
        $t(`${KEYS}.walk.step.${step}.title`, promptValues)
      }}</CardTitle>
      <CardDescription>
        {{ $t(`${KEYS}.walk.step.${step}.description`, promptValues) }}
      </CardDescription>
    </CardHeader>

    <CardContent class="space-y-4">
      <!-- decoration: the description above already says how far along it is -->
      <Progress :model-value="progress" class="h-1" aria-hidden="true" />

      <div class="grid gap-2 sm:grid-cols-2">
        <SendspinSyncWalkTarget
          v-for="target in targets"
          :key="target.playerId"
          v-bind="target"
          :recording="measuring === target.playerId"
          :seconds-left="secondsLeft"
          :disabled="disabled"
          @click="emit('measure', target.playerId, false)"
        />
      </div>

      <!-- What to do about a reading that came out badly, while the user is
           still standing where they took it. Taking it again replaces it: a poor
           reading left in would go on pulling at the result. -->
      <Alert v-if="retry && !measuring" variant="warning">
        <TriangleAlert class="h-4 w-4" aria-hidden="true" />
        <AlertTitle>
          {{ $t(`${KEYS}.walk.retry.${retry.confidence}`, [retry.name]) }}
        </AlertTitle>
        <AlertDescription class="space-y-2">
          <p>{{ $t(`${KEYS}.walk.retry.advice`) }}</p>
          <Button
            size="sm"
            variant="warning"
            :disabled="disabled"
            @click="emit('measure', retry.playerId, true)"
          >
            {{ $t(`${KEYS}.walk.retry.action`, [retry.name]) }}
          </Button>
        </AlertDescription>
      </Alert>

      <!-- Deliberately not a live region: the countdown would talk over the
           screen reader for the whole recording. -->
      <p class="flex items-start gap-2 text-sm text-muted-foreground">
        <Info class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          {{ $t(guidance.key, guidance.values) }}
          <template v-if="!measuring">
            {{ $t(`${KEYS}.walk.checklist`) }}
          </template>
        </span>
      </p>
    </CardContent>

    <!-- Always within reach: the house is silent for as long as this card is up,
         and leaving the page must not be the only way to end that. -->
    <CardFooter class="flex-col items-stretch gap-2 sm:flex-row">
      <Button variant="outline" :disabled="disabled" @click="emit('stop')">
        <Square
          class="size-3.5"
          fill="currentColor"
          stroke-width="0"
          aria-hidden="true"
        />
        {{ $t(`${KEYS}.walk.stop`) }}
      </Button>
      <Button
        v-if="visits.length"
        variant="ghost"
        :disabled="disabled"
        @click="emit('clear')"
      >
        <RotateCcw class="size-4" aria-hidden="true" />
        {{ $t(`${KEYS}.walk.clear`) }}
      </Button>
    </CardFooter>
  </Card>
</template>

<script setup lang="ts">
import SendspinSyncWalkTarget from "@/components/sendspin-sync/SendspinSyncWalkTarget.vue";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { Measurement } from "@/composables/sendspin-sync/useCalibrationRun";
import {
  MAX_PLAUSIBLE_RATE_PPM,
  type LatencyFit,
} from "@/helpers/sendspin-sync/latencyFit";
import { measurementConfidence } from "@/helpers/sendspin-sync/confidence";
import type { CalibrationPlayer } from "@/plugins/api/interfaces";
import { Info, RotateCcw, Square, TriangleAlert } from "@lucide/vue";
import { computed, onMounted, useTemplateRef } from "vue";

const KEYS = "providers.sendspin.calibration";

/** Where the walk has got to, which is the one thing the screen asks for. */
type Step = "start" | "next" | "repeat" | "check" | "done";

const {
  players,
  selected,
  visits,
  anchor,
  needsBracket,
  needsCheck,
  disabled,
  measuring,
  secondsLeft = 0,
  fit = null,
} = defineProps<{
  players: CalibrationPlayer[];
  selected: string[];
  visits: Measurement[];
  /** The speaker measured first, which the repeat is asked of. */
  anchor: string | null;
  needsBracket: boolean;
  needsCheck: boolean;
  disabled: boolean;
  /** The speaker currently being recorded, if any. */
  measuring: string | null;
  /** Seconds left of the reading in progress. */
  secondsLeft?: number;
  /** The fit of the readings so far, for a rough delay per speaker. */
  fit?: LatencyFit | null;
}>();

const emit = defineEmits<{
  /** `replace` takes the speaker's latest reading out before the new one goes in. */
  measure: [playerId: string, replace: boolean];
  stop: [];
  clear: [];
}>();

// The picker this card replaces took the focus with it, and a keyboard or
// screen reader user would otherwise be left at the top of the page.
const header = useTemplateRef<{ $el: HTMLElement }>("header");
onMounted(() => header.value?.$el?.focus?.());

const names = computed(
  () => new Map(players.map((player) => [player.player_id, player.name])),
);

function nameOf(playerId: string): string {
  return names.value.get(playerId) ?? playerId;
}

/** The most recent reading of each speaker, by player id. */
const readings = computed(() => {
  const latest = new Map<string, Measurement>();
  for (const visit of visits) latest.set(visit.playerId, visit);
  return latest;
});

/**
 * The speaker to repeat once the clock rate is pinned but untested.
 *
 * The earliest measured of those still read only once, because the second
 * reading has to sit far enough from the first to say anything: the same reason
 * the walk asks for the anchor at the end rather than in the middle.
 */
const checkTarget = computed(() => {
  const counts = new Map<string, number>();
  for (const visit of visits)
    counts.set(visit.playerId, (counts.get(visit.playerId) ?? 0) + 1);
  return (
    visits.find((visit) => counts.get(visit.playerId) === 1)?.playerId ?? null
  );
});

const step = computed<Step>(() => {
  if (!visits.length) return "start";
  if (selected.some((playerId) => !readings.value.has(playerId))) return "next";
  if (needsBracket && anchor) return "repeat";
  if (needsCheck && checkTarget.value) return "check";
  return "done";
});

/**
 * The reading just taken, when it came out badly enough to take again.
 *
 * Only the latest one: it is the speaker the user is standing at, and the only
 * one they can do anything about without walking back.
 */
const retry = computed(() => {
  const latest = visits[visits.length - 1];
  if (!latest) return null;
  const confidence = measurementConfidence(latest);
  if (confidence === "good") return null;
  return {
    playerId: latest.playerId,
    name: nameOf(latest.playerId),
    confidence,
  };
});

/** The line under the speakers: what to do now, or how long is left of doing it. */
const guidance = computed<{ key: string; values: unknown[] }>(() => {
  if (!measuring) return { key: `${KEYS}.walk.how`, values: [] };
  return secondsLeft > 0
    ? { key: `${KEYS}.walk.listening_left`, values: [secondsLeft] }
    : { key: `${KEYS}.walk.listening`, values: [] };
});

/** The share of the picked speakers measured so far, in percent. */
const progress = computed(() =>
  selected.length ? (readings.value.size / selected.length) * 100 : 0,
);

/** The speaker the current step names, if it names one. */
const asked = computed(() => {
  switch (step.value) {
    case "repeat":
      return anchor;
    case "check":
      return checkTarget.value;
    default:
      return null;
  }
});

/** What the current step's wording has to fill in. */
const promptValues = computed(() =>
  step.value === "next"
    ? [readings.value.size, selected.length]
    : [asked.value ? nameOf(asked.value) : ""],
);

// below this a speaker counts as in time with the first one
const IN_TIME_MS = 1;

/**
 * How far a speaker is from the first one measured, while the walk goes on.
 *
 * Only once a second speaker is measured, and not when the fit is off the
 * scale, because then the numbers mean nothing.
 */
const plausibleFit = computed(() =>
  fit && Math.abs(fit.rateErrorPpm) <= MAX_PLAUSIBLE_RATE_PPM ? fit : null,
);

interface Estimate {
  value: { key: string; values: unknown[] };
  note: { key: string; values: unknown[] };
}

function estimateOf(playerId: string): Estimate | null {
  const offsets = plausibleFit.value?.offsetsMs;
  if (!offsets || !anchor || Object.keys(offsets).length < 2) return null;
  if (!(playerId in offsets) || !(anchor in offsets)) return null;
  if (playerId === anchor)
    return {
      value: { key: `${KEYS}.walk.estimate.zero`, values: [] },
      note: { key: `${KEYS}.walk.estimate.reference`, values: [] },
    };
  const difference = offsets[playerId] - offsets[anchor];
  const anchorName = nameOf(anchor);
  if (Math.abs(difference) < IN_TIME_MS)
    return {
      value: { key: `${KEYS}.walk.estimate.zero`, values: [] },
      note: { key: `${KEYS}.walk.estimate.in_time`, values: [anchorName] },
    };
  return {
    value: {
      key: `${KEYS}.walk.estimate.ms`,
      values: [Math.round(Math.abs(difference))],
    },
    note: {
      key: `${KEYS}.walk.estimate.${difference > 0 ? "behind" : "ahead"}`,
      values: [anchorName],
    },
  };
}

/**
 * One button per speaker, in the order they were picked.
 *
 * `asked` marks the speakers this step is asking for, which is the only thing
 * the emphasis means — every speaker stays pressable at every step, because
 * going out of order measures perfectly well and re-measuring is what the
 * closing steps ask for outright.
 */
const targets = computed(() =>
  selected.map((playerId) => {
    const reading = readings.value.get(playerId) ?? null;
    return {
      playerId,
      name: nameOf(playerId),
      reading,
      confidence: reading ? measurementConfidence(reading) : null,
      estimate: estimateOf(playerId),
      asked:
        asked.value === null
          ? step.value !== "done" && !reading
          : asked.value === playerId,
    };
  }),
);
</script>
