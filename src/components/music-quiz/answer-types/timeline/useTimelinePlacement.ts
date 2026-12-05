import {
  startTimelineDrag,
  type TimelineDragHandle,
} from "@/components/music-quiz/answer-types/timeline/timelineDrag";
import {
  flip,
  landingSquash,
} from "@/components/music-quiz/answer-types/timeline/timelineMotion";
import type { MusicQuizTimelineEntry } from "@/composables/music-quiz/useMusicQuiz";
import { getTimelinePositionAriaLabel } from "@/helpers/music_quiz_timeline_place";
import { $t } from "@/plugins/i18n";
import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from "vue";

export interface TimelinePlacementProps {
  entries: MusicQuizTimelineEntry[];
  /** How many songs sit above the playing song; null until it's moved in. */
  position: number | null;
  locked: boolean;
  disabled: boolean;
}

export interface TimelinePlacementEmit {
  (event: "update:position", position: number): void;
  /** The song is being dragged or is still landing from a drop. */
  (event: "moving", moving: boolean): void;
}

/**
 * Place the playing song in the timeline by dragging it, tapping a gap or an
 * open space, or with the keyboard. Closes the spaces on a tap elsewhere or
 * Escape, and when the answer locks or a new round starts.
 */
export function useTimelinePlacement(
  props: TimelinePlacementProps,
  emit: TimelinePlacementEmit,
  listRef: Ref<HTMLOListElement | null>,
  songCard: () => HTMLElement | null,
) {
  // Where the song would land while it's being dragged.
  const dragTarget = ref<number | null>(null);
  // Spaces are open between the songs, waiting for a tap.
  const choosing = ref(false);
  const announcement = ref("");
  let drag: TimelineDragHandle | undefined;
  // The drag handles a pointer press, so the click that follows it is skipped.
  let pressed = false;

  // Not placed yet: the song waits at the top, above the dashed gaps.
  const waiting = computed(() => props.position === null && !props.locked);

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
    const started = startTimelineDrag(event, {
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
    // A refused press (say, while the last drop still lands) keeps that drop's handle.
    if (!started) return;
    drag = started;
    emit("moving", true);
  }

  /** Lands a dropped song in its place now, rather than after it settles. */
  function finishDrop() {
    drag?.land();
  }

  /** A click without a press (assistive technology) works like a tap. */
  function onClick() {
    if (pressed) {
      pressed = false;
      return;
    }
    toggleSpaces();
  }

  function onKey(event: KeyboardEvent) {
    // A dropped song takes its place once it lands; a key now would fight it.
    if (props.locked || props.disabled || settling()) return;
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

  watch(choosing, (open) => {
    if (open) {
      document.addEventListener("click", onOutsideClick, true);
      document.addEventListener("keydown", onEscape);
    } else {
      removeDocumentListeners();
    }
  });
  // A locked answer or a new round closes them too, and stops a drag. (Separate
  // sources: the timeline array is replaced on every game update, which isn't a
  // change.)
  watch([() => props.locked, () => props.entries.length], () => {
    choosing.value = false;
    drag?.stop();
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
    drag?.stop();
    removeDocumentListeners();
  });

  return {
    dragTarget,
    choosing,
    announcement,
    waiting,
    pick,
    startDrag,
    finishDrop,
    onClick,
    onKey,
  };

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

  /** Open the spaces, or close them when they're open. */
  function toggleSpaces() {
    if (props.locked || props.disabled) return;
    if (choosing.value) closeSpaces();
    else void openSpaces(true);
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

  // Tapping anywhere else, or Escape, closes the spaces. On click, not on
  // pointerdown: closing them moves what's below (Lock in) up, and a tap that
  // started on Lock in should still land on it.
  function onOutsideClick(event: MouseEvent) {
    if (!listRef.value?.contains(event.target as Node)) closeSpaces();
  }

  function onEscape(event: KeyboardEvent) {
    if (event.key === "Escape") closeSpaces();
  }

  function removeDocumentListeners() {
    document.removeEventListener("click", onOutsideClick, true);
    document.removeEventListener("keydown", onEscape);
  }
}
