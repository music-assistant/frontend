<template>
  <div class="flex flex-col gap-2 md:py-1" data-testid="config-slider">
    <span
      v-if="label"
      class="text-muted-foreground flex shrink-0 items-center gap-1.5 text-sm"
      data-field-label
    >
      <span class="min-w-0">{{ label }}</span>
      <AdvancedTag />
    </span>
    <FieldHelp />
    <div class="flex flex-1 items-center gap-2">
      <Slider
        :model-value="sliderValue"
        :min="min"
        :max="max"
        :step="step"
        :disabled="disabled"
        :thumb-label="label"
        :thumb-described-by="describedBy"
        class="flex-1"
        @update:model-value="onSlide"
        @value-commit="onSlideCommit"
      />
      <NumberField
        :model-value="number"
        :disabled="disabled"
        :min="min"
        :max="max"
        :step="step"
        :format-options="formatOptions"
        class="w-[100px] shrink-0"
        @update:model-value="onType"
      >
        <NumberFieldContent>
          <NumberFieldInput
            :aria-label="label || undefined"
            :aria-describedby="describedBy"
          />
          <NumberFieldDecrement />
          <NumberFieldIncrement />
        </NumberFieldContent>
      </NumberField>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { Slider } from "@/components/ui/slider";
import { useDescribedBy } from "@/composables/useFieldHelp";
import type { ConfigValueType } from "@/plugins/api/interfaces";
import { computed } from "vue";
import AdvancedTag from "./AdvancedTag.vue";
import FieldHelp from "./FieldHelp.vue";

/** A number within a range: a slider, with a number field to type the exact value. */
const props = defineProps<{
  label: string;
  value?: ConfigValueType;
  min: number;
  max: number;
  // a float moves in halves, an integer in whole steps
  float?: boolean;
  // overrides the step the float flag picks
  step?: number;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  "update:value": [value: ConfigValueType];
  /** The value is settled: the slider was let go or a number was entered. */
  commit: [value: ConfigValueType];
}>();

const describedBy = useDescribedBy();

const step = computed(() => props.step ?? (props.float ? 0.5 : 1));
const number = computed(() =>
  typeof props.value === "number" ? props.value : undefined,
);
const sliderValue = computed(() => [number.value ?? props.min]);
const formatOptions = computed(() => ({
  maximumFractionDigits: fractionDigits(step.value),
}));

const onSlide = (values: number[] | undefined) => {
  if (values?.length) emit("update:value", values[0]);
};

const onSlideCommit = (values: number[]) => {
  if (values.length) emit("commit", values[0]);
};

const onType = (value: number | undefined) => {
  emit("update:value", value ?? null);
  emit("commit", value ?? null);
};

const fractionDigits = (value: number) =>
  String(value).split(".")[1]?.length ?? 0;
</script>
