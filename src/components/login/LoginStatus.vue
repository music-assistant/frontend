<template>
  <div class="py-6 text-center">
    <div class="mb-4 flex justify-center">
      <slot name="icon" />
    </div>
    <p
      v-if="title"
      data-slot="login-status-title"
      class="mb-2 text-xl/8 font-medium"
    >
      {{ title }}
    </p>
    <slot />
  </div>
</template>

<script setup lang="ts">
defineProps<{
  /** The headline under the icon; omitted when not set. */
  title?: string;
}>();
</script>
