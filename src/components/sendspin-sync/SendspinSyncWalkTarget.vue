<template>
  <SendspinSyncSpeakerTile
    as="button"
    type="button"
    :player-id="playerId"
    :name="name"
    :tone="recording ? 'active' : asked ? 'emphasis' : 'neutral'"
    class="w-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 enabled:hover:bg-accent/50 disabled:cursor-not-allowed"
    :class="{ 'disabled:opacity-60': !recording }"
    :disabled="disabled"
    :data-asked="asked || undefined"
  >
    <template #leading>
      <!-- Ahead of the name so the button announces as an action rather than
           as a speaker that happens to be pressable. -->
      <span class="sr-only">
        {{ $t(`${KEYS}.walk.${reading ? "again" : "measure"}`) }}
      </span>
      <span
        aria-hidden="true"
        class="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums"
        :class="chipClass"
      >
        <template v-if="recording">
          <template v-if="secondsLeft > 0">{{ secondsLeft }}</template>
          <Spinner v-else class="size-4" />
        </template>
        <Check v-else-if="reading" class="size-4" />
        <Mic v-else class="size-4" />
      </span>
    </template>

    <template #status>
      <span>
        {{
          reading
            ? $t(`${KEYS}.walk.found`, [reading.found, reading.expected])
            : $t(`${KEYS}.walk.not_measured`)
        }}
      </span>
      <Badge
        v-if="confidence"
        :variant="CONFIDENCE_VARIANT[confidence]"
        class="px-1.5 py-0 text-[11px]"
      >
        {{ $t(`${KEYS}.confidence.${confidence}`) }}
      </Badge>
      <!-- A tick alone reads as finished; a measured speaker can still be
           measured again, and the closing steps ask for exactly that. -->
      <span v-if="reading" class="basis-full">
        {{ $t(`${KEYS}.walk.again_hint`) }}
      </span>
    </template>

    <template #trailing>
      <!-- a figure, so it stands apart from the status lines -->
      <span
        v-if="estimate"
        class="flex max-w-1/2 shrink-0 flex-col items-end text-right"
        data-testid="sendspin-sync-estimate"
      >
        <span class="text-base font-semibold whitespace-nowrap tabular-nums">
          {{ $t(estimate.value.key, estimate.value.values) }}
        </span>
        <span class="text-xs text-muted-foreground">
          {{ $t(estimate.note.key, estimate.note.values) }}
        </span>
      </span>
      <!-- the sr-only prefix already says it -->
      <span
        v-else-if="asked && !recording"
        aria-hidden="true"
        class="shrink-0 text-sm font-semibold text-primary"
      >
        {{ $t(`${KEYS}.walk.measure`) }}
      </span>
    </template>
  </SendspinSyncSpeakerTile>
</template>

<script setup lang="ts">
import SendspinSyncSpeakerTile from "@/components/sendspin-sync/SendspinSyncSpeakerTile.vue";
import { Badge, type BadgeVariants } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import type { Measurement } from "@/composables/sendspin-sync/useCalibrationRun";
import type { Confidence } from "@/helpers/sendspin-sync/confidence";
import { Check, Mic } from "@lucide/vue";
import { computed } from "vue";

const KEYS = "providers.sendspin.calibration";

const CONFIDENCE_VARIANT: Record<Confidence, BadgeVariants["variant"]> = {
  good: "secondary",
  weak: "warning",
  poor: "destructive",
};

/** A string to translate, with what it has to fill in. */
interface Phrase {
  key: string;
  values: unknown[];
}

const {
  reading,
  asked,
  recording,
  secondsLeft = 0,
} = defineProps<{
  playerId: string;
  name: string;
  /** The speaker's latest reading, if it has one. */
  reading: Measurement | null;
  confidence: Confidence | null;
  /** How far the speaker is from the first one measured, once that is known. */
  estimate: { value: Phrase; note: Phrase } | null;
  /** True when the current step asks for this speaker. */
  asked: boolean;
  /** True while this speaker is being recorded. */
  recording: boolean;
  /** Seconds left of the reading in progress. */
  secondsLeft?: number;
  disabled: boolean;
}>();

const chipClass = computed(() => {
  if (recording) return "bg-primary text-primary-foreground";
  if (reading)
    return "bg-green-600/15 text-green-600 dark:bg-green-400/15 dark:text-green-400";
  if (asked) return "bg-primary/15 text-primary";
  return "bg-muted text-muted-foreground";
});
</script>
