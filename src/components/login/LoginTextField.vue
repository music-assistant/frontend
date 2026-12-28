<template>
  <Field class="gap-2" :data-invalid="error ? true : undefined">
    <FieldLabel
      :for="inputId"
      class="leading-[1.425] data-slot:text-foreground"
      >{{ label }}</FieldLabel
    >
    <InputGroup
      class="h-12 rounded-[10px] bg-foreground/3 data-slot:border-foreground/38 dark:bg-foreground/5"
    >
      <!-- Vuetify's .bg-transparent also sets a text colour, so ours needs the
           stronger selector -->
      <InputGroupInput
        v-bind="$attrs"
        :id="inputId"
        ref="input"
        v-model="model"
        class="h-full px-4 text-base data-slot:text-foreground md:text-base"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? errorId : undefined"
      />
      <slot name="end" />
    </InputGroup>
    <FieldError v-if="error" :id="errorId" class="px-4 text-xs/3">
      {{ error }}
    </FieldError>
  </Field>
</template>

<script setup lang="ts">
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupInput } from "@/components/ui/input-group";
import { useId, useTemplateRef } from "vue";

// attributes such as the placeholder and key listeners belong to the input
defineOptions({ inheritAttrs: false });

const model = defineModel<string>({ required: true });

defineProps<{
  label: string;
  /** Why the value was refused; marks the field as invalid. */
  error?: string | null;
}>();

const inputId = useId();
const errorId = useId();
const input = useTemplateRef<InstanceType<typeof InputGroupInput>>("input");

defineExpose({ focus: () => input.value?.focus() });
</script>
