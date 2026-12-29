<template>
  <div class="overflow-hidden">
    <div v-for="(item, index) in items" :key="itemKey?.(item) ?? index">
      <slot :item="item" :index="index" />
    </div>
  </div>
</template>

<script setup lang="ts" generic="T">
defineProps<{
  items: T[];
  // ties a row to its item instead of to its position in the list
  itemKey?: (item: T) => string | undefined;
}>();

defineSlots<{
  default(props: { item: T; index: number }): unknown;
}>();
</script>
