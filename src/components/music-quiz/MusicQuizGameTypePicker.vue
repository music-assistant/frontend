<template>
  <section class="grid auto-rows-fr gap-3 sm:grid-cols-2">
    <button
      v-for="type in types"
      :key="type.id"
      type="button"
      class="hover:border-primary focus-visible:ring-ring bg-card flex items-center gap-3 rounded-xl border p-4 text-start transition-colors focus-visible:ring-2 focus-visible:outline-none"
      :class="{ 'border-primary': selectedId === type.id }"
      :aria-pressed="selectedId === type.id"
      @click="emit('select', type)"
    >
      <span
        class="bg-primary/10 text-primary grid size-12 shrink-0 place-items-center rounded-md"
      >
        <component :is="type.icon" class="size-6" />
      </span>
      <span class="flex min-w-0 flex-col gap-1">
        <span class="font-semibold">{{ $t(type.labelKey) }}</span>
        <span class="text-muted-foreground text-sm">
          {{ $t(type.descriptionKey) }}
        </span>
      </span>
    </button>
  </section>
</template>

<script setup lang="ts">
import type { MusicQuizGameDefinition } from "@/components/music-quiz/game_types";
import { $t } from "@/plugins/i18n";

defineProps<{
  types: MusicQuizGameDefinition[];
  selectedId: string | null;
}>();
const emit = defineEmits<{ select: [type: MusicQuizGameDefinition] }>();
</script>
