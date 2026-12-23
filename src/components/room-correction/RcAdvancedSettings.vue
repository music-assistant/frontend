<template>
  <div class="grid gap-5" data-testid="advanced-settings">
    <p class="text-sm text-muted-foreground">
      {{ $t("room_correction.advanced.intro") }}
    </p>

    <section class="grid gap-3 border-t pt-4">
      <div class="grid gap-0.5">
        <h3 class="text-xs font-semibold text-muted-foreground uppercase">
          {{ $t("room_correction.advanced.corrected") }}
        </h3>
        <!-- repeats the line of the Off/On switch, which is out of view here and announces it -->
        <p class="min-h-4 truncate text-xs" aria-hidden="true">
          {{ stateText }}
        </p>
      </div>
      <RcDesignOptions
        :options="options"
        :keys="optionKeys"
        @change="(changes) => emit('changeOptions', changes)"
      />
    </section>

    <section class="grid gap-3 border-t pt-4">
      <div class="grid gap-0.5">
        <h3 class="text-xs font-semibold text-muted-foreground uppercase">
          {{ $t("room_correction.advanced.precision") }}
        </h3>
        <p class="text-sm text-muted-foreground">
          {{ $t("room_correction.advanced.precision_hint") }}
        </p>
        <p class="min-h-4 truncate text-xs" aria-hidden="true">
          {{ stateText }}
        </p>
      </div>
      <Field
        v-for="step in steps"
        :key="step"
        orientation="horizontal"
        class="border-l-2 border-border pl-3"
      >
        <FieldContent>
          <FieldLabel :for="`${formId}-${step}`" class="flex-wrap">
            {{ variantTitle(step) }}
            <Badge variant="outline">
              {{ $t("room_correction.advanced.high_cpu") }}
            </Badge>
          </FieldLabel>
          <FieldDescription>
            {{ $t(`room_correction.advanced.steps.${step}.description`) }}
          </FieldDescription>
        </FieldContent>
        <Switch
          :id="`${formId}-${step}`"
          :model-value="stepOn(step)"
          @update:model-value="(value) => toggleStep(step, value)"
        />
      </Field>
      <p v-if="refusal" class="flex gap-1.5 text-sm text-muted-foreground">
        <Info class="mt-0.5 size-4 shrink-0" />
        {{ refusal }}
      </p>
    </section>

    <div class="flex justify-end border-t pt-4">
      <Button
        variant="outline"
        size="sm"
        class="h-auto min-h-8 max-w-full py-1.5 whitespace-normal"
        :disabled="atDefaults"
        @click="emit('reset')"
      >
        <RotateCcw />
        {{ $t("room_correction.advanced.reset") }}
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import { Info, RotateCcw } from "@lucide/vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import type {
  RoomCorrectionOption,
  RoomCorrectionOptions,
  RoomCorrectionResult,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { errorMessage, variantTitle } from "@/helpers/room_correction";
import { $t } from "@/plugins/i18n";
import RcDesignOptions from "./RcDesignOptions.vue";

const props = defineProps<{
  options: RoomCorrectionOptions;
  variant: RoomCorrectionVariant;
  variants: RoomCorrectionResult["variants"];
  recommended: RoomCorrectionVariant;
  optionKeys: RoomCorrectionOption[];
  atDefaults: boolean;
  // what plays, or that it changes right now
  stateText: string;
}>();
const emit = defineEmits<{
  changeOptions: [options: RoomCorrectionOptions];
  pickVariant: [variant: RoomCorrectionVariant];
  reset: [];
}>();

// each step is a version that builds on the one before, none is Recommended
const STEPS: RoomCorrectionVariant[] = [
  "detailed",
  "bass_timing",
  "full_timing",
];
const formId = useId();

const steps = computed(() =>
  STEPS.filter((step) => props.variants[step]?.not_allowed === null),
);
const refusal = computed(() => {
  const reason = STEPS.map((step) => props.variants[step]?.not_allowed).find(
    Boolean,
  );
  return reason ? errorMessage(reason) : null;
});

function stepOn(step: RoomCorrectionVariant): boolean {
  return STEPS.indexOf(props.variant) >= STEPS.indexOf(step);
}

function toggleStep(step: RoomCorrectionVariant, on: boolean) {
  const index = STEPS.indexOf(step);
  emit("pickVariant", on ? step : (STEPS[index - 1] ?? props.recommended));
}
</script>
