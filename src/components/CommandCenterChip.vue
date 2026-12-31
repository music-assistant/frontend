<template>
  <button
    type="button"
    class="command-center-chip"
    :aria-pressed="active"
    @mousedown.prevent
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    // whether a chip that is one of several choices is the chosen one; leave it
    // out for a chip that runs an action
    active?: boolean;
  }>(),
  { active: undefined },
);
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

.command-center-chip:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 1px;
}

.command-center-chip[aria-pressed="true"] {
  background: var(--primary);
  border-color: transparent;
  color: var(--primary-foreground);
}
</style>
