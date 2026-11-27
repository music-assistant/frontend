<template>
  <div v-if="findings.length" class="flex flex-wrap gap-1.5">
    <button
      v-for="finding in findings"
      :key="finding.number"
      type="button"
      data-finding
      class="inline-flex items-center gap-1.5 rounded-full border bg-muted py-0.5 pr-2.5 pl-1 text-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      :class="
        openNote === finding.number ? 'border-foreground' : 'border-transparent'
      "
      :aria-pressed="openNote === finding.number"
      @pointerenter="emit('hover', finding.number)"
      @pointerleave="emit('hover', null)"
      @click="emit('pin', finding.number)"
    >
      <span
        class="grid size-[18px] place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background"
      >
        {{ finding.number }}
      </span>
      {{ finding.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
import type { RoomFinding } from "@/helpers/about_room";

defineProps<{ findings: RoomFinding[]; openNote: number | null }>();
const emit = defineEmits<{ hover: [number | null]; pin: [number] }>();
</script>
