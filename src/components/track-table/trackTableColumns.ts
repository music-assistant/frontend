export type TrackColumn =
  | "handle"
  | "number"
  | "title"
  | "album"
  | "year"
  | "bpm"
  | "key"
  | "energy"
  | "sources"
  | "favorite"
  | "favorite_date"
  | "duration"
  | "play"
  | "menu";

// the columns the user can switch off in the column picker
export type OptionalTrackColumn =
  | "album"
  | "number"
  | "year"
  | "bpm"
  | "key"
  | "energy"
  | "sources"
  | "favorite_date";

export const OPTIONAL_TRACK_COLUMNS: OptionalTrackColumn[] = [
  "album",
  "number",
  "year",
  "bpm",
  "key",
  "energy",
  "sources",
  "favorite_date",
];

// BPM, key and energy are only known for analysed tracks, and the sources are
// there to check where a track plays from, so they start switched off
const OFF_BY_DEFAULT: OptionalTrackColumn[] = [
  "bpm",
  "key",
  "energy",
  "sources",
  // only known for items the signed-in user has liked; most rows would be blank
  "favorite_date",
];
export const DEFAULT_TRACK_COLUMNS: OptionalTrackColumn[] =
  OPTIONAL_TRACK_COLUMNS.filter((column) => !OFF_BY_DEFAULT.includes(column));

// troubleshooting details, offered on the expert experience only
const EXPERT_COLUMNS: OptionalTrackColumn[] = ["sources"];

// shared by the header and the rows; the inset lines the first column up with
// the listing's title and the menu with the toolbar's right-most button. A
// phone keeps the gaps small, so the title has room beside the other columns
export const TRACK_TABLE_GRID_CLASS =
  "grid items-center gap-x-2 ps-[5px] pe-px sm:gap-x-4";

// px, matching the rows' h-14
export const TRACK_ROW_HEIGHT = 56;

// left to right
const COLUMN_ORDER: TrackColumn[] = [
  "number",
  "title",
  "album",
  "year",
  "bpm",
  "key",
  "energy",
  "sources",
  "favorite",
  "favorite_date",
  "duration",
  "play",
  "menu",
];

// the table width (px) a column needs before it is shown; title and the menu
// always are
const MIN_TABLE_WIDTH: Partial<Record<TrackColumn, number>> = {
  album: 600,
  duration: 480,
  favorite: 600,
  favorite_date: 850,
  number: 600,
  // only shown once switched on, so they outrank year; the sources column is
  // narrow, so it fits before the analysis columns do
  sources: 750,
  bpm: 850,
  key: 850,
  energy: 850,
  year: 900,
};

const COLUMN_WIDTH: Record<TrackColumn, string> = {
  handle: "1.25rem",
  number: "2rem",
  title: "minmax(0,4fr)",
  album: "minmax(0,3fr)",
  year: "3rem",
  bpm: "3rem",
  key: "4rem",
  energy: "3.5rem",
  sources: "4.25rem",
  favorite: "2rem",
  favorite_date: "6.5rem",
  duration: "3.5rem",
  play: "1.75rem",
  menu: "2.5rem",
};

/**
 * Whether the table is too narrow to show the column, whether or not the user
 * switched it on.
 */
export function isHiddenAtWidth(
  column: TrackColumn,
  tableWidth: number,
): boolean {
  return tableWidth < (MIN_TABLE_WIDTH[column] ?? 0);
}

/**
 * The columns the column picker offers, in order: every optional column on the
 * expert experience, else all but the expert ones.
 */
export function offeredTrackColumns(expert: boolean): OptionalTrackColumn[] {
  if (expert) return OPTIONAL_TRACK_COLUMNS;
  return OPTIONAL_TRACK_COLUMNS.filter(
    (column) => !EXPERT_COLUMNS.includes(column),
  );
}

/**
 * The columns to show, in order: the ones that are always there, plus each
 * column the user switched on once the table is wide enough for it. Touch
 * devices, which cannot hover the artwork to play, get a play column.
 */
export function visibleTrackColumns(
  enabled: readonly OptionalTrackColumn[],
  tableWidth: number,
  touch = false,
): TrackColumn[] {
  return COLUMN_ORDER.filter((column) => {
    if (column === "play") return touch;
    if (isOptional(column) && !enabled.includes(column)) return false;
    return !isHiddenAtWidth(column, tableWidth);
  });
}

/**
 * The CSS grid template that lays out these columns, shared by the header and
 * every row so they line up.
 */
export function trackTableGridTemplate(
  columns: readonly TrackColumn[],
): string {
  return columns.map((column) => COLUMN_WIDTH[column]).join(" ");
}

function isOptional(column: TrackColumn): column is OptionalTrackColumn {
  return (OPTIONAL_TRACK_COLUMNS as TrackColumn[]).includes(column);
}
