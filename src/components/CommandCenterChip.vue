<template>
  <button
    type="button"
    class="command-center-chip"
    :data-active="active"
    @mousedown.prevent
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
defineProps<{
  active?: boolean;
}>();
</script>

<style scoped>
.command-center-chip {
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 0.75rem;
  line-height: 1.25;
  white-space: nowrap;
  color: var(--muted-foreground);
  cursor: pointer;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;
}

.command-center-chip:hover {
  color: var(--foreground);
}

.command-center-chip[data-active="true"] {
  background: var(--primary);
  border-color: transparent;
  color: var(--primary-foreground);
}
</style>
