<template>
  <div class="@container p-4">
    <!-- Below @xl the slider takes its own row at full width. Classes that differ by width carry
         a variant, because Vuetify has classes of the same name that ignore the breakpoint. -->
    <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
      <span
        class="min-w-[100px] text-muted-foreground @max-xl:flex-1 @max-xl:wrap-break-word @xl:pl-2"
      >
        {{ config.label }}
      </span>
      <div
        class="min-w-0 @max-xl:order-last @max-xl:w-full @xl:flex-1 @xl:pr-4"
      >
        <Slider
          :model-value="[sliderModel]"
          :min="sliderMin"
          :max="sliderMax"
          :step="sliderStep"
          :aria-label="config.label"
          :thumb-label="config.label"
          @update:model-value="onSlide"
        />
      </div>
      <div class="flex items-center gap-2">
        <Input
          v-model="displayValue"
          type="number"
          class="w-24 shrink-0"
          :aria-label="config.label"
          @focus="isEditing = true"
          @blur="isEditing = false"
        />
        <span class="min-w-[40px] @max-xl:min-w-6 @max-xl:text-right">
          {{ config.unit }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { $t } from "@/plugins/i18n";
import { ref, computed } from "vue";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";

type ParameterConfig = {
  // Minimum value for the slider
  min: number;
  // Maximum value for the slider
  max: number;
  // Step increment for the slider
  step: number;
  label: string;
  unit: string;
  // Whether the slider should behave logarithmically
  is_log: boolean;
  // Fixed decimal places for the readout; falls back to magnitude-based
  // formatting when unset.
  decimals?: number;
};

const props = defineProps<{
  type: "gain" | "q" | "frequency" | ParameterConfig;
}>();

const model = defineModel<number>({ required: true });
const isEditing = ref(false);

const config = computed((): ParameterConfig => {
  if (props.type === "gain") {
    return {
      min: -15,
      max: 15,
      step: 0.1,
      label: $t("settings.dsp.parameter.gain"),
      unit: "dB",
      is_log: false,
    };
  } else if (props.type === "q") {
    return {
      min: 0.1,
      max: 20,
      step: 0.1,
      label: $t("settings.dsp.parameter.q_factor"),
      unit: "",
      is_log: false,
    };
  } else if (props.type === "frequency") {
    return {
      min: 20,
      max: 20000,
      step: 1,
      label: $t("settings.dsp.parameter.frequency"),
      unit: "Hz",
      is_log: true,
    };
  } else {
    return props.type;
  }
});

// Computed property for compact display of the value
const displayValue = computed({
  get: () => {
    if (isEditing.value) {
      return model.value.toString();
    }
    if (config.value.decimals !== undefined) {
      return model.value.toFixed(config.value.decimals);
    }
    if (model.value > 1000) return model.value.toFixed(0);
    if (model.value > 100) return model.value.toFixed(1);
    return model.value.toFixed(2);
  },
  set: (value: string) => {
    // A number field reports "" while its text is no number yet, such as "40." or "-"
    if (value === "") return;
    const num = Number(value);
    if (Number.isNaN(num)) return;
    // Clamp to range so a typed readout can't push a (log) slider out of bounds.
    model.value = Math.min(config.value.max, Math.max(config.value.min, num));
  },
});

// Computed properties for the slider model
const sliderModel = computed({
  get: () => {
    if (config.value.is_log) {
      return Math.log10(model.value);
    } else {
      return model.value;
    }
  },
  set: (value: number) => {
    if (config.value.is_log) {
      model.value = Math.pow(10, value);
    } else {
      model.value = value;
    }
  },
});

const onSlide = (value?: number[]) => {
  if (!value?.length) return;
  sliderModel.value = value[0];
};

const sliderMax = computed(() => {
  if (config.value.is_log) {
    return Math.log10(config.value.max);
  } else {
    return config.value.max;
  }
});
const sliderMin = computed(() => {
  if (config.value.is_log) {
    return Math.log10(config.value.min);
  } else {
    return config.value.min;
  }
});
const sliderStep = computed(() => {
  // Log sliders need a non-zero step: reka-ui divides by it when snapping, so
  // Math.log10(1) = 0 would give NaN (Vuetify treated it as continuous).
  if (config.value.is_log) {
    return 0.001;
  } else {
    return config.value.step;
  }
});
</script>
