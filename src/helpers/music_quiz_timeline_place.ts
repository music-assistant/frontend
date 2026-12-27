import type { MusicQuizTimelineEntry } from "@/composables/music-quiz/useMusicQuiz";
import { $t } from "@/plugins/i18n";

/** A row of the list the playing song is placed in. */
export type MusicQuizTimelinePlaceRow =
  | {
      kind: "entry";
      key: string;
      entry: MusicQuizTimelineEntry;
      /** The gap above this song, while the playing song waits. */
      gap?: number;
    }
  | { kind: "end"; key: string; gap: number }
  | { kind: "song"; key: string }
  | { kind: "space"; key: string; position: number; order: number };

/**
 * The list's rows: the playing song `position` songs down (top while it's
 * null), the timeline's songs, and either the open spaces between them or
 * the dashed gaps above each one and at the end.
 */
export function getTimelinePlaceRows(
  entries: MusicQuizTimelineEntry[],
  position: number | null,
  { showSpaces, showGaps }: { showSpaces: boolean; showGaps: boolean },
): MusicQuizTimelinePlaceRow[] {
  const rows: MusicQuizTimelinePlaceRow[] = [];
  const songAt = position ?? 0;
  let order = 0;
  for (let gap = 0; gap <= entries.length; gap++) {
    if (gap === songAt) rows.push({ kind: "song", key: "playing-song" });
    // No space where the song already sits.
    if (showSpaces && gap !== position) {
      rows.push({
        kind: "space",
        key: `space-${gap}`,
        position: gap,
        order: order++,
      });
    }
    const entry = entries[gap];
    if (entry) {
      rows.push({
        kind: "entry",
        key: entry.entry_id,
        entry,
        gap: showGaps ? gap : undefined,
      });
    } else if (showGaps) {
      rows.push({ kind: "end", key: "end-gap", gap });
    }
  }
  return rows;
}

/** A place in the timeline by its years: "Before 2008", "Between 1996 and 2015". */
export function getTimelinePlaceLabel(
  entries: MusicQuizTimelineEntry[],
  slot: number,
): string {
  const previous = entries[slot - 1];
  const next = entries[slot];
  if (!previous && next) {
    return $t("providers.music_quiz.timeline_place_before_year", [
      next.release_year,
    ]);
  }
  if (previous && !next) {
    return $t("providers.music_quiz.timeline_place_after_year", [
      previous.release_year,
    ]);
  }
  if (previous && next) {
    return previous.release_year === next.release_year
      ? $t("providers.music_quiz.timeline_place_in_year", [
          previous.release_year,
        ])
      : $t("providers.music_quiz.timeline_place_between_years", [
          previous.release_year,
          next.release_year,
        ]);
  }
  return $t("providers.music_quiz.timeline_place_here");
}

interface SlotKeys {
  before: string;
  after: string;
  between: string;
}

const PLACE_KEYS: SlotKeys = {
  before: "providers.music_quiz.timeline_place_before",
  after: "providers.music_quiz.timeline_place_after",
  between: "providers.music_quiz.timeline_place_between",
};

const POSITION_KEYS: SlotKeys = {
  before: "providers.music_quiz.timeline_position_before",
  after: "providers.music_quiz.timeline_position_after",
  between: "providers.music_quiz.timeline_position_between",
};

/** A place in the timeline for screen readers: "Place before 2008: Paparazzi". */
export function getTimelinePlaceAriaLabel(
  entries: MusicQuizTimelineEntry[],
  slot: number,
): string {
  return describeSlot(entries, slot, PLACE_KEYS);
}

/** Where the song sits, for screen readers: "Before 2008: Paparazzi". */
export function getTimelinePositionAriaLabel(
  entries: MusicQuizTimelineEntry[],
  slot: number,
): string {
  return describeSlot(entries, slot, POSITION_KEYS);
}

/** A slot by the years and titles of the songs around it. */
function describeSlot(
  entries: MusicQuizTimelineEntry[],
  slot: number,
  keys: SlotKeys,
): string {
  const previous = entries[slot - 1];
  const next = entries[slot];
  if (!previous && next) {
    return $t(keys.before, [next.release_year, next.title]);
  }
  if (previous && !next) {
    return $t(keys.after, [previous.release_year, previous.title]);
  }
  if (previous && next) {
    return $t(keys.between, [
      previous.release_year,
      previous.title,
      next.release_year,
      next.title,
    ]);
  }
  return $t("providers.music_quiz.timeline_place_here");
}
