<template>
  <div class="flex w-full flex-col gap-2 py-1">
    <label
      v-if="label"
      :for="inputId"
      class="text-muted-foreground flex items-center gap-1.5 text-sm"
      data-field-label
    >
      <span class="min-w-0">{{ label }}</span>
      <AdvancedTag />
    </label>
    <FieldHelp />
    <slot />
    <p v-if="error" :id="errorId" class="text-destructive m-0 text-sm">
      {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
import AdvancedTag from "./AdvancedTag.vue";
import FieldHelp from "./FieldHelp.vue";

/**
 * A config field's label and help above its control, and the reason the value
 * is invalid below it.
 */
defineProps<{
  label: string;
  // the id of the control the label names
  inputId: string;
  error?: string;
  // the id the error text gets, for the control's aria-describedby
  errorId: string;
}>();
</script>
