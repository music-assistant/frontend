<template>
  <ol class="flex items-center gap-2 text-sm text-muted-foreground">
    <li
      v-for="(step, index) in STEPS"
      :key="step"
      class="flex items-center gap-2"
      :class="{ 'min-w-0 flex-1': index > 0 }"
      :aria-current="step === current ? 'step' : undefined"
    >
      <span
        v-if="index > 0"
        aria-hidden="true"
        class="h-0.5 min-w-4 flex-1 rounded-full"
        :class="index <= currentIndex ? 'bg-primary' : 'bg-border'"
      ></span>
      <span
        aria-hidden="true"
        class="grid size-6 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold"
        :class="circleClass(index)"
      >
        <Check v-if="index < currentIndex" class="size-3.5" stroke-width="3" />
        <template v-else>{{ index + 1 }}</template>
      </span>
      <span
        class="whitespace-nowrap"
        :class="
          step === current ? 'font-semibold text-foreground' : 'max-sm:sr-only'
        "
      >
        {{ $t(`providers.sendspin.calibration.steps.${step}`) }}
      </span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import { Check } from "@lucide/vue";
import { computed } from "vue";

type SyncStep = "pick" | "measure" | "results";

const STEPS: SyncStep[] = ["pick", "measure", "results"];

const { current } = defineProps<{
  /** The step the flow is on; the ones before it show as done. */
  current: SyncStep;
}>();

const currentIndex = computed(() => STEPS.indexOf(current));

function circleClass(index: number): string {
  if (index === currentIndex.value)
    return "border-primary bg-primary text-primary-foreground";
  if (index < currentIndex.value) return "border-primary text-primary";
  return "border-border bg-card";
}
</script>
