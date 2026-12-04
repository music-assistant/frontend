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
import { startTimelineDrag } from "@/components/music-quiz/answer-types/timeline/timelineDrag";
import {
  flip,
  landingSquash,
} from "@/components/music-quiz/answer-types/timeline/timelineMotion";
import type { MusicQuizTimelineEntry } from "@/composables/music-quiz/useMusicQuiz";
import {
  getTimelinePlaceAriaLabel,
  getTimelinePlaceLabel,
  getTimelinePlaceRows,
  getTimelinePositionAriaLabel,
  type MusicQuizTimelinePlaceRow,
} from "@/helpers/music_quiz_timeline_place";
import { $t } from "@/plugins/i18n";
import { AudioLines } from "@lucide/vue";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useId,
  watch,
  type ComponentPublicInstance,
} from "vue";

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
// Where the song would land while it's being dragged.
const dragTarget = ref<number | null>(null);
// Spaces are open between the songs, waiting for a tap.
const choosing = ref(false);
const announcement = ref("");
let stopDrag: (() => void) | undefined;
// The drag handles a pointer press, so the click that follows it is skipped.
let pressed = false;

// Not placed yet: the song waits at the top, above the dashed gaps.
const waiting = computed(() => props.position === null && !props.locked);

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

function rowElements(): HTMLElement[] {
  return Array.from(listRef.value?.children ?? []) as HTMLElement[];
}

/**
 * What glides when the list changes: the songs themselves, not their rows, as
 * a gap above a song moves it within its row. The playing song's row holds
 * no gap, so it glides as a whole (its card does the landing squash).
 */
function glideElements(): HTMLElement[] {
  return [
    ...rowElements().filter((row) => row.dataset.row === "song"),
    ...(listRef.value?.querySelectorAll<HTMLElement>("[data-glide]") ?? []),
  ];
}

/** True while a dropped song is still settling into place. */
function settling(): boolean {
  return !!songCard()?.parentElement?.dataset.dragging;
}

async function moveTo(slot: number) {
  emit("update:position", slot);
  announcement.value = getTimelinePositionAriaLabel(props.entries, slot);
  await nextTick();
}

async function openSpaces(focusFirst = false) {
  announcement.value = $t("providers.music_quiz.timeline_tap_hint");
  // The gaps give way to the spaces; the songs glide rather than jolt.
  await flip(glideElements, async () => {
    choosing.value = true;
    await nextTick();
  });
  if (!focusFirst) return;
  listRef.value
    ?.querySelector<HTMLElement>('[data-testid="timeline-space"]')
    ?.focus();
}

/** Close the spaces; the songs glide back together. */
function closeSpaces() {
  if (!choosing.value) return;
  // A focused space is about to go; keep the keyboard on the song.
  const hadFocus = !!listRef.value?.contains(document.activeElement);
  void flip(glideElements, async () => {
    choosing.value = false;
    await nextTick();
  }).then(() => {
    if (hadFocus) songCard()?.focus({ preventScroll: true });
  });
}

function pick(slot: number) {
  // A tap while a dropped song is still landing would fight the drop.
  if (settling()) return;
  void flip(glideElements, async () => {
    choosing.value = false;
    await moveTo(slot);
  }).then(() => {
    landingSquash(songCard());
    songCard()?.focus({ preventScroll: true });
  });
}

function startDrag(event: PointerEvent) {
  pressed = true;
  if (props.locked || props.disabled) return;
  // With the spaces open, a tap on the song just closes them again.
  if (choosing.value) {
    closeSpaces();
    return;
  }
  const list = listRef.value;
  const card = songCard()?.parentElement;
  if (!list || !card) return;
  // A gap grows to exactly the song's height while it's dragged over.
  list.style.setProperty("--timeline-song-height", `${card.offsetHeight}px`);
  stopDrag = startTimelineDrag(event, {
    list,
    card,
    entries: rowElements().filter((row) => row.dataset.row === "entry"),
    slot: props.position ?? 0,
    gaps: waiting.value
      ? {
          slots: [
            ...list.querySelectorAll<HTMLElement>(
              '[data-testid="timeline-gap"]',
            ),
          ],
          songs: [...list.querySelectorAll<HTMLElement>("[data-glide]")],
        }
      : undefined,
    onTarget: (slot, cancelling) => {
      // Being called off: it goes back, so nothing lights up.
      dragTarget.value = cancelling ? null : slot;
    },
    onDrop: async (slot, _moved, cancelled) => {
      dragTarget.value = null;
      // Called off: the song goes back where it was, placed or not.
      if (cancelled) return;
      if (waiting.value) {
        // The gaps close as it's placed; the songs glide up, not jump.
        await flip(glideElements, async () => {
          for (const row of rowElements()) {
            row.style.transition = "none";
            row.style.transform = "";
          }
          await moveTo(slot);
        });
      } else {
        await moveTo(slot);
      }
      landingSquash(songCard());
    },
    onTap: () => {
      dragTarget.value = null;
      void openSpaces();
    },
    onEnd: () => emit("moving", false),
  });
  if (stopDrag) emit("moving", true);
}

/** A click without a press (assistive technology) works like a tap. */
function onClick() {
  if (pressed) {
    pressed = false;
    return;
  }
  toggleSpaces();
}

/** Open the spaces, or close them when they're open. */
function toggleSpaces() {
  if (props.locked || props.disabled) return;
  if (choosing.value) closeSpaces();
  else void openSpaces(true);
}

function onKey(event: KeyboardEvent) {
  if (props.locked || props.disabled) return;
  const last = props.entries.length;
  const slot = props.position;
  let next: number | undefined;
  if (event.key === "Escape" && choosing.value) {
    event.preventDefault();
    closeSpaces();
    return;
  } else if (event.key === "ArrowUp") {
    next = slot === null ? 0 : Math.max(0, slot - 1);
  } else if (event.key === "ArrowDown") {
    next = slot === null ? Math.min(1, last) : Math.min(last, slot + 1);
  } else if (event.key === "Enter" || event.key === " ") {
    // The song isn't a native button, so its keys do what a click does.
    event.preventDefault();
    toggleSpaces();
    return;
  }
  if (next === undefined) return;
  event.preventDefault();
  choosing.value = false;
  const target = next;
  void flip(glideElements, () => moveTo(target)).then(() =>
    songCard()?.focus(),
  );
}

// Tapping anywhere else, or Escape, closes the spaces. On click, not on
// pointerdown: closing them moves what's below (Lock in) up, and a tap that
// started on Lock in should still land on it.
function onOutsideClick(event: MouseEvent) {
  if (!listRef.value?.contains(event.target as Node)) closeSpaces();
}
function onEscape(event: KeyboardEvent) {
  if (event.key === "Escape") closeSpaces();
}
watch(choosing, (open) => {
  if (open) {
    document.addEventListener("click", onOutsideClick, true);
    document.addEventListener("keydown", onEscape);
  } else {
    document.removeEventListener("click", onOutsideClick, true);
    document.removeEventListener("keydown", onEscape);
  }
});
// A locked answer or a new round closes them too, and stops a drag. (Separate
// sources: the timeline array is replaced on every game update, which isn't a
// change.)
watch([() => props.locked, () => props.entries.length], () => {
  choosing.value = false;
  stopDrag?.();
  dragTarget.value = null;
});
// Cleared when a failed lock unlocks it, so locking in again is heard too.
watch(
  () => props.locked,
  (locked) => {
    announcement.value = locked
      ? $t("providers.music_quiz.timeline_locked_in")
      : "";
  },
);
onBeforeUnmount(() => {
  stopDrag?.();
  document.removeEventListener("click", onOutsideClick, true);
  document.removeEventListener("keydown", onEscape);
});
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
