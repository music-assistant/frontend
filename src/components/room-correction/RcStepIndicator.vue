<template>
  <ol
    class="grid list-none grid-cols-4 gap-2 p-0"
    :aria-label="$t('room_correction.steps.label')"
  >
    <li
      v-for="(item, index) in steps"
      :key="item"
      class="grid min-w-0 gap-2"
      :aria-current="item === current ? 'step' : undefined"
    >
      <span
        class="h-1 rounded-full transition-colors"
        :class="index <= steps.indexOf(current) ? 'bg-primary' : 'bg-muted'"
      ></span>
      <span
        class="text-xs leading-tight"
        :class="
          item === current
            ? 'font-medium text-foreground'
            : 'text-muted-foreground'
        "
      >
        {{ $t(`room_correction.steps.${item}`) }}
      </span>
    </li>
  </ol>
</template>

<script setup lang="ts">
defineProps<{ steps: string[]; current: string }>();
</script>
