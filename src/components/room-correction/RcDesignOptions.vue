<template>
  <FieldGroup class="gap-4">
    <Field v-for="key in keys" :key="key" orientation="horizontal">
      <FieldContent>
        <FieldLabel :for="`${formId}-${key}`" class="flex-wrap">
          {{ $t(`room_correction.options.${key}`) }}
          <template v-if="key === 'pair_cancel'">
            <Badge variant="outline">
              {{ $t("room_correction.advanced.high_cpu") }}
            </Badge>
            <Badge variant="outline">
              {{ $t("settings.stage.options.experimental") }}
            </Badge>
          </template>
        </FieldLabel>
        <FieldDescription>
          {{ $t(`room_correction.options.${key}_description`) }}
        </FieldDescription>
      </FieldContent>
      <Switch
        :id="`${formId}-${key}`"
        :model-value="options[key] ?? false"
        @update:model-value="(value) => emit('change', { [key]: value })"
      />
    </Field>
  </FieldGroup>
</template>

<script setup lang="ts">
import { useId } from "vue";
import { Badge } from "@/components/ui/badge";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import type {
  RoomCorrectionOption,
  RoomCorrectionOptions,
} from "@/composables/room-correction/types";

defineProps<{
  options: RoomCorrectionOptions;
  keys: RoomCorrectionOption[];
}>();
const emit = defineEmits<{ change: [options: RoomCorrectionOptions] }>();

const formId = useId();
</script>
