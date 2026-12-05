<template>
  <!-- One list: the playing song waits at the top until it's placed, with a
       dashed gap everywhere it can go (top, between the songs, bottom). Drag
       it, tap a gap, or tap the song to open spaces between the songs. -->
  <ol
    ref="listRef"
    class="flex list-none flex-col gap-2"
    :aria-label="$t('providers.music_quiz.timeline_order')"
    data-testid="timeline-drag"
  >
    <li
      v-for="row in rows"
      :key="row.key"
      :data-row="row.kind"
      :class="
        row.kind === 'space'
          ? 'timeline-space'
          : row.kind === 'song'
            ? 'flex flex-col gap-3'
            : 'flex flex-col gap-2'
      "
      :style="
        row.kind === 'space'
          ? { animationDelay: `${row.order * 30}ms` }
          : undefined
      "
    >
      <template v-if="row.kind === 'song'">
        <TimelineDragSong
          ref="songCardRef"
          :subtitle="subtitle"
          :placed="position !== null"
          :locked="locked"
          :disabled="disabled"
          :choosing="choosing"
          :described-by="keysHintId"
          @pointerdown="startDrag"
          @click="onClick"
          @keydown="onKey"
        />
        <slot v-if="locked" name="after-song" />
      </template>

      <!-- A space the song can go: no years, the song's own icon. -->
      <button
        v-else-if="row.kind === 'space'"
        type="button"
        class="bg-primary/10 border-primary/40 text-primary hover:bg-primary/20 focus-visible:ring-primary/60 grid size-full place-items-center rounded-xl border-2 outline-none focus-visible:ring-3 focus-visible:ring-inset"
        :aria-label="spaceLabel(row.position)"
        data-testid="timeline-space"
        @click="pick(row.position)"
      >
        <AudioLines class="size-5 opacity-70" aria-hidden="true" />
      </button>

      <template v-else>
        <!-- A gap the waiting song can go in: a quarter of a song card's
             height (84px). It sits above its song, so it moves with it. While
             the song is dragged over it, it grows to the song's size. -->
        <button
          v-if="row.gap !== undefined"
          type="button"
          class="timeline-gap focus-visible:ring-primary/60 w-full rounded-xl border-2 border-dashed outline-none focus-visible:ring-3"
          :class="
            dragTarget === row.gap
              ? 'border-primary bg-primary/10 h-(--timeline-song-height)'
              : 'border-muted-foreground/30 hover:border-primary/60 hover:bg-primary/5 h-[21px] bg-transparent'
          "
          :aria-label="spaceLabel(row.gap)"
          :disabled="disabled"
          data-testid="timeline-gap"
          @click="pick(row.gap)"
        ></button>
        <TimelineEntryCard
          v-if="row.kind === 'entry'"
          :entry="row.entry"
          data-glide
        />
      </template>
    </li>
  </ol>
  <p :id="keysHintId" class="sr-only">
    {{ $t("providers.music_quiz.timeline_drag_keys") }}
  </p>
  <p class="sr-only" aria-live="polite">{{ announcement }}</p>
</template>

<script setup lang="ts">
import TimelineDragSong from "@/components/music-quiz/answer-types/timeline/TimelineDragSong.vue";
import TimelineEntryCard from "@/components/music-quiz/answer-types/timeline/TimelineEntryCard.vue";
import { useTimelinePlacement } from "@/components/music-quiz/answer-types/timeline/useTimelinePlacement";
import type { MusicQuizTimelineEntry } from "@/composables/music-quiz/useMusicQuiz";
import {
  getTimelinePlaceAriaLabel,
  getTimelinePlaceLabel,
  getTimelinePlaceRows,
  type MusicQuizTimelinePlaceRow,
} from "@/helpers/music_quiz_timeline_place";
import { $t } from "@/plugins/i18n";
import { AudioLines } from "@lucide/vue";
import { computed, ref, useId, type ComponentPublicInstance } from "vue";

const props = defineProps<{
  entries: MusicQuizTimelineEntry[];
  /** How many songs sit above the playing song; null until it's moved in. */
  position: number | null;
  locked: boolean;
  disabled: boolean;
}>();
const emit = defineEmits<{
  "update:position": [position: number];
  /** The song is being dragged or is still landing from a drop. */
  moving: [moving: boolean];
}>();

const listRef = ref<HTMLOListElement | null>(null);
const songCardRef = ref<
  ComponentPublicInstance[] | ComponentPublicInstance | null
>(null);
const keysHintId = useId();

const {
  dragTarget,
  choosing,
  announcement,
  waiting,
  pick,
  startDrag,
  finishDrop,
  onClick,
  onKey,
} = useTimelinePlacement(props, emit, listRef, songCard);

defineExpose({ finishDrop });

const rows = computed<MusicQuizTimelinePlaceRow[]>(() => {
  const showSpaces = choosing.value && !props.locked;
  return getTimelinePlaceRows(props.entries, props.position, {
    showSpaces,
    // The open spaces stand in for the gaps.
    showGaps: waiting.value && !showSpaces,
  });
});

const subtitle = computed(() => {
  if (choosing.value) return $t("providers.music_quiz.timeline_tap_hint");
  const shown = dragTarget.value ?? props.position;
  if (shown === null) return $t("providers.music_quiz.timeline_drag_hint");
  const place = slotLabel(shown);
  return props.locked
    ? `${$t("providers.music_quiz.timeline_locked_in")} · ${place}`
    : place;
});

function slotLabel(slot: number): string {
  return getTimelinePlaceLabel(props.entries, slot);
}

function spaceLabel(slot: number): string {
  return getTimelinePlaceAriaLabel(props.entries, slot);
}

function songCard(): HTMLElement | null {
  const card = songCardRef.value;
  const instance = Array.isArray(card) ? card[0] : card;
  return (instance?.$el as HTMLElement | undefined) ?? null;
}
</script>

<style scoped>
/* Spaces grow open with the same small bounce as the drag. The negative
   margin cancels the list gap while a space is still flat. */
.timeline-space {
  height: 3.5rem;
  animation: timeline-space-open 0.42s cubic-bezier(0.34, 1.46, 0.64, 1) both;
}

@keyframes timeline-space-open {
  from {
    height: 0;
    margin-top: -0.5rem;
    opacity: 0;
  }
  to {
    height: 3.5rem;
    margin-top: 0;
    opacity: 1;
  }
}

/* Gaps fade in rather than pop, while the songs glide around them, and grow
   with the drag's bounce when the song is dragged over one. */
.timeline-gap {
  animation: timeline-gap-in 0.3s ease-out both;
  transition:
    height 0.3s cubic-bezier(0.34, 1.46, 0.64, 1),
    background-color 0.15s,
    border-color 0.15s;
}

@keyframes timeline-gap-in {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .timeline-space,
  .timeline-gap {
    animation: none;
    transition: none;
  }
}
</style>
