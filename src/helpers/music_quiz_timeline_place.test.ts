import type { MusicQuizTimelineEntry } from "@/composables/music-quiz/useMusicQuiz";
import { describe, expect, it, vi } from "vitest";
import {
  getTimelinePlaceAriaLabel,
  getTimelinePlaceLabel,
  getTimelinePlaceRows,
  getTimelinePositionAriaLabel,
} from "./music_quiz_timeline_place";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown[] = []) =>
    values.length ? `${key}:${values.join(",")}` : key,
}));

function entry(id: string, year: number): MusicQuizTimelineEntry {
  return {
    entry_id: id,
    release_year: year,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    track_uri: `library://track/${id}`,
    image_url: null,
    is_anchor: false,
  };
}

const ENTRIES = [entry("a", 1996), entry("b", 2015)];

function kinds(rows: ReturnType<typeof getTimelinePlaceRows>) {
  return rows.map((row) => (row.kind === "entry" ? row.key : row.kind));
}

describe("getTimelinePlaceRows", () => {
  it("puts a waiting song on top, with a gap above each song and at the end", () => {
    const rows = getTimelinePlaceRows(ENTRIES, null, {
      showSpaces: false,
      showGaps: true,
    });

    expect(kinds(rows)).toEqual(["song", "a", "b", "end"]);
    expect(rows.map((row) => ("gap" in row ? row.gap : undefined))).toEqual([
      undefined,
      0,
      1,
      2,
    ]);
  });

  it("opens a space everywhere but where the song sits", () => {
    const rows = getTimelinePlaceRows(ENTRIES, 1, {
      showSpaces: true,
      showGaps: false,
    });

    expect(kinds(rows)).toEqual(["space", "a", "song", "b", "space"]);
    expect(
      rows.flatMap((row) =>
        row.kind === "space" ? [[row.position, row.order]] : [],
      ),
    ).toEqual([
      [0, 0],
      [2, 1],
    ]);
  });
});

describe("timeline place labels", () => {
  it("names a place by the years around it", () => {
    expect(getTimelinePlaceLabel(ENTRIES, 0)).toBe(
      "providers.music_quiz.timeline_place_before_year:1996",
    );
    expect(getTimelinePlaceLabel(ENTRIES, 1)).toBe(
      "providers.music_quiz.timeline_place_between_years:1996,2015",
    );
    expect(getTimelinePlaceLabel(ENTRIES, 2)).toBe(
      "providers.music_quiz.timeline_place_after_year:2015",
    );
    expect(getTimelinePlaceLabel([entry("a", 2001), entry("b", 2001)], 1)).toBe(
      "providers.music_quiz.timeline_place_in_year:2001",
    );
  });

  it("adds the songs' titles for screen readers", () => {
    expect(getTimelinePlaceAriaLabel(ENTRIES, 1)).toBe(
      "providers.music_quiz.timeline_place_between:1996,Song a,2015,Song b",
    );
    expect(getTimelinePlaceAriaLabel([], 0)).toBe(
      "providers.music_quiz.timeline_place_here",
    );
  });

  it("says where the song sits by the songs around it", () => {
    expect(getTimelinePositionAriaLabel(ENTRIES, 0)).toBe(
      "providers.music_quiz.timeline_position_before:1996,Song a",
    );
    expect(getTimelinePositionAriaLabel(ENTRIES, 1)).toBe(
      "providers.music_quiz.timeline_position_between:1996,Song a,2015,Song b",
    );
    expect(getTimelinePositionAriaLabel(ENTRIES, 2)).toBe(
      "providers.music_quiz.timeline_position_after:2015,Song b",
    );
  });
});
