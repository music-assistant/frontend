<template>
  <div
    :class="
      compact
        ? 'grid gap-1 sm:grid-cols-[16rem_minmax(0,1fr)] sm:items-center sm:gap-3'
        : 'grid gap-1.5'
    "
  >
    <span v-if="!compact" :id="labelId" class="text-xs text-muted-foreground">
      {{ $t("room_correction.result.listen.switch") }}
    </span>
    <RadioGroupRoot
      :model-value="selected"
      orientation="horizontal"
      class="relative grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
      :aria-labelledby="compact ? undefined : labelId"
      :aria-label="
        compact ? $t('room_correction.result.listen.switch') : undefined
      "
      @update:model-value="choose"
    >
      <span
        aria-hidden="true"
        class="absolute top-1 bottom-1 left-1 w-[calc(50%-0.375rem)] rounded-md border-1 shadow-sm transition-[translate,background-color,border-color,opacity] duration-[320ms] ease-[cubic-bezier(.4,0,.2,1)] motion-reduce:transition-none"
        :class="tileClass"
      ></span>
      <RadioGroupItem
        v-for="option in OPTIONS"
        :key="option"
        :value="option"
        class="relative flex flex-col items-center gap-1.5 rounded-md px-2 text-base leading-none font-semibold outline-none transition-colors duration-[320ms] ease-[cubic-bezier(.4,0,.2,1)] focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none"
        :class="[
          compact ? 'pt-2 pb-1.5' : 'pt-3 pb-2.5',
          option === selected ? selectedTextClass : 'text-muted-foreground',
        ]"
      >
        <svg
          viewBox="0 0 96 24"
          aria-hidden="true"
          class="h-[26px] w-[104px] overflow-visible fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path
            :d="CURVES[option]"
            class="stroke-[2.25] transition-opacity duration-[450ms] ease-in-out"
            :class="{ 'opacity-50': running(option) }"
          />
          <path
            :d="CURVES[option]"
            pathLength="100"
            class="rc-spark stroke-[3.75] transition-opacity duration-[450ms] ease-in-out motion-reduce:hidden"
            :class="running(option) ? 'rc-spark-run opacity-100' : 'opacity-0'"
          />
        </svg>
        {{ $t(option) }}
      </RadioGroupItem>
    </RadioGroupRoot>
    <!-- the longest state sizes the line, so a wrapping one moves nothing -->
    <p class="grid" :class="compact ? 'text-xs' : 'text-sm'" aria-live="polite">
      <span
        class="[grid-area:1/1]"
        :class="[
          stateKey === 'switched' ? 'text-foreground' : 'text-muted-foreground',
          compact ? 'truncate' : 'min-h-5',
        ]"
        data-testid="correction-state"
      >
        {{ stateText }}
      </span>
      <span
        v-for="key in STATE_KEYS"
        :key="key"
        class="invisible [grid-area:1/1]"
        :class="{ truncate: compact }"
        aria-hidden="true"
      >
        {{ textOf(key) }}
      </span>
    </p>
  </div>
</template>

<script setup lang="ts">
import type { AcceptableValue } from "reka-ui";
import { RadioGroupItem, RadioGroupRoot } from "reka-ui";
import { computed, useId } from "vue";
import { $t } from "@/plugins/i18n";

type Option = "off" | "on";

const OPTIONS: Option[] = ["off", "on"];
const STATE_KEYS = [
  "switched",
  "switching",
  "updating",
  "updating_off",
  "not_playing",
] as const;
type StateKey = (typeof STATE_KEYS)[number];
const COMPACT_KEYS: Record<StateKey, string> = {
  switched: "switched",
  switching: "switching_short",
  updating: "updating_short",
  updating_off: "updating_off",
  not_playing: "not_playing",
};
const CURVES: Record<Option, string> = {
  off: "M4,22 C7,16 9,4 14,3 C18,2 20,16 25,17 C29,18 31,8 36,8 C41,8 43,13 49,12 C54,11 58,9.5 63,11 C68,12.5 72,9 77,10 C83,11 88,14 92,20",
  on: "M4,22 C7,16 10,11.5 16,11.5 C30,11.5 60,11.5 76,11.5 C83,11.5 88,14 92,20",
};

const props = defineProps<{
  // null while nothing is compared
  correctionOn: boolean | null;
  switching: boolean;
  designing: boolean;
  // the player plays music, a paused one does not
  playing: boolean;
  compact?: boolean;
}>();
const emit = defineEmits<{ set: [on: boolean] }>();

const labelId = useId();
const busy = computed(() => props.designing || props.switching);
// no option has an empty value, so none is selected while nothing is compared
const selected = computed(() => {
  if (props.correctionOn === null) return "";
  return props.correctionOn ? "on" : "off";
});
const tileClass = computed(() => {
  if (props.correctionOn === null) return "border-transparent opacity-0";
  if (props.correctionOn) {
    return "translate-x-[calc(100%+0.25rem)] border-transparent bg-primary";
  }
  return "border-transparent bg-card dark:border-muted-foreground/30 dark:bg-input";
});
const selectedTextClass = computed(() =>
  props.correctionOn ? "text-primary-foreground" : "text-foreground",
);
const stateKey = computed((): StateKey | null => {
  if (props.designing) {
    return props.correctionOn && props.playing ? "updating" : "updating_off";
  }
  if (!props.playing) return "not_playing";
  if (props.switching) return "switching";
  if (props.correctionOn === null) return null;
  return "switched";
});
const stateText = computed(() =>
  stateKey.value ? textOf(stateKey.value) : "",
);
defineExpose({ stateText });

function textOf(key: StateKey) {
  return $t(
    `room_correction.result.listen.${props.compact ? COMPACT_KEYS[key] : key}`,
  );
}

function running(option: Option): boolean {
  return busy.value && option === selected.value;
}

function choose(value: AcceptableValue) {
  if (value === selected.value) return;
  emit("set", value === "on");
}
</script>

<style scoped>
/* the dash pauses where it is while hidden, so it goes on from there when it shows again */
.rc-spark {
  stroke-dasharray: 9 100;
  animation: rc-run 1.5s linear infinite paused;
}

.rc-spark-run {
  animation-play-state: running;
}

@keyframes rc-run {
  from {
    stroke-dashoffset: 9;
  }
  to {
    stroke-dashoffset: -100;
  }
}
</style>
