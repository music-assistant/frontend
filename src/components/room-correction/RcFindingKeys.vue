<template>
  <div v-if="findings.length" class="grid min-w-0 gap-2">
    <div class="flex flex-wrap gap-1.5">
      <button
        v-for="finding in findings"
        :key="finding.number"
        type="button"
        data-finding
        class="inline-flex items-center gap-1.5 rounded-full border bg-muted py-0.5 pr-2.5 pl-1 text-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        :class="
          openNote === finding.number
            ? 'border-foreground'
            : 'border-transparent'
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
    <RcFindingNote
      v-if="open"
      ref="note"
      class="scroll-mb-4"
      :finding="open"
      :title="after ? open.titleAfter : open.title"
      :text="after ? open.textAfter : open.text"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef, watch } from "vue";
import type { RoomFinding } from "@/helpers/about_room";
import RcFindingNote from "./RcFindingNote.vue";

const props = defineProps<{
  findings: RoomFinding[];
  // the graph shows the room as expected after the correction
  after?: boolean;
  openNote: number | null;
  // the note clicked or tapped open
  pinned: number | null;
}>();
const emit = defineEmits<{ hover: [number | null]; pin: [number] }>();

const note = useTemplateRef("note");
const open = computed(() =>
  props.findings.find((finding) => finding.number === props.openNote),
);

// a number tapped on the graph can be a screen away from its note
watch(
  () => props.pinned,
  () => note.value?.$el.scrollIntoView?.({ block: "nearest" }),
  { flush: "post" },
);
</script>
