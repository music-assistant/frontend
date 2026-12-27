<template>
  <LabeledField
    :label="label"
    :input-id="inputId"
    :error="error"
    :error-id="errorId"
  >
    <Textarea
      :id="inputId"
      :model-value="inputValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :required="required"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="describedBy"
      class="max-h-60 min-h-24"
      @update:model-value="emit('update:value', String($event))"
      @blur="emit('blur')"
    />
  </LabeledField>
</template>

<script setup lang="ts">
/**
 * A text field for text of more than one line, such as a description in the
 * user's own words.
 */
import { Textarea } from "@/components/ui/textarea";
import { useDescribedBy } from "@/composables/useFieldHelp";
import type { ConfigValueType } from "@/plugins/api/interfaces";
import { computed, useId } from "vue";
import LabeledField from "./LabeledField.vue";

const props = defineProps<{
  label: string;
  value?: ConfigValueType;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
}>();

const emit = defineEmits<{
  "update:value": [value: ConfigValueType];
  blur: [];
}>();

const inputId = useId();
const errorId = useId();
const describedBy = useDescribedBy(() => [props.error && errorId]);

const inputValue = computed(() =>
  props.value === null || props.value === undefined ? "" : String(props.value),
);
</script>
