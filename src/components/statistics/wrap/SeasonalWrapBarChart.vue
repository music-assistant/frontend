<template>
  <div class="flex items-end gap-1.5" role="img" :aria-label="label">
    <div
      v-for="(column, index) in columns"
      :key="column.label"
      class="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5"
    >
      <div class="flex min-h-0 w-full flex-1 items-end justify-center">
        <span
          v-if="stub || column.value > 0"
          class="block min-h-[3px] w-full max-w-7 rounded-[3px] sm:max-w-9"
          :class="column.highlighted ? WRAP_HIGHLIGHT_CLASS : barClass"
          :data-highlighted="column.highlighted || undefined"
          :style="{ height: `${barPercent(column.value)}%` }"
        ></span>
      </div>
      <span
        class="h-4 shrink-0 text-xs leading-4 whitespace-nowrap"
        :class="[
          labelClass(index),
          column.highlighted ? 'font-medium text-white' : 'text-white/80',
        ]"
      >
        {{ column.label }}
      </span>
    </div>
  </div>
</template>

<script lang="ts">
/** The primary colour lightened, for 3:1 against the strong backdrop over a white cover. */
export const WRAP_HIGHLIGHT_CLASS =
  "bg-[color-mix(in_srgb,var(--primary)_80%,white)]";
</script>

<script setup lang="ts">
import { computed } from "vue";

interface BarColumn {
  label: string;
  value: number;
  highlighted: boolean;
}

const props = defineProps<{
  columns: BarColumn[];
  // read out in place of the bars, so it names every value
  label: string;
  // bars in a tint of the primary colour instead of white
  tinted?: boolean;
  // a column without plays keeps a small bar
  stub?: boolean;
  // on a phone, label every other column even when there are few
  sparseLabels?: boolean;
}>();

const STUB_PERCENT = 6;
// more columns than this label every other one on a phone, so twelve decades fit 360 px
const ROOMY_COLUMNS = 8;

const crowded = computed(() => props.columns.length > ROOMY_COLUMNS);
const sparse = computed(() => props.sparseLabels || crowded.value);
// labels alternate from the highlighted column, or else the newest one
const anchorIndex = computed(() => {
  const highlighted = props.columns.findIndex((column) => column.highlighted);
  return highlighted === -1 ? props.columns.length - 1 : highlighted;
});
const max = computed(() =>
  Math.max(...props.columns.map((column) => column.value)),
);
// light enough for 3:1 against the strong backdrop over a white cover
const barClass = computed(() =>
  props.tinted
    ? "bg-[color-mix(in_oklab,var(--primary)_35%,rgb(255_255_255/0.5))]"
    : "bg-white/50",
);

const barPercent = (value: number) =>
  Math.max(props.stub ? STUB_PERCENT : 0, (value / max.value) * 100);
// a sparse chart keeps the labels of its outer columns inside its box
const labelClass = (index: number): string[] => {
  if (!sparse.value) return [];
  const classes =
    (index - anchorIndex.value) % 2 === 0 ? [] : ["max-sm:invisible"];
  if (index === 0) {
    classes.push(crowded.value ? "self-start" : "max-sm:self-start");
  }
  if (index === props.columns.length - 1) {
    classes.push(crowded.value ? "self-end" : "max-sm:self-end");
  }
  return classes;
};
</script>
