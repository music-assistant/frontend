import {
  ImageType,
  MediaType,
  type ItemMapping,
  type StatisticsSeasonalWrap,
  type StatisticsTopItemResult,
} from "@/plugins/api/interfaces";
import { itemMapping } from "./itemMapping";

/** Unix seconds of a local midnight, as the server bounds a wrap in the browser's timezone. */
export const localSeconds = (year: number, month: number, day: number) =>
  new Date(year, month, day).getTime() / 1000;

/** A track ranking entry with a cover at `https://img.example/<cover>.jpg`, or none. */
export function topTrack(
  name: string,
  plays: number,
  cover?: string,
): StatisticsTopItemResult {
  const item: ItemMapping = itemMapping({
    item_id: name,
    name,
    media_type: MediaType.TRACK,
    image: cover
      ? {
          type: ImageType.THUMB,
          path: `https://img.example/${cover}.jpg`,
          provider: "library",
          remotely_accessible: true,
        }
      : null,
  });
  return { item, play_count: plays, artists: [] };
}

/** An artist ranking entry with a picture at `https://img.example/<picture>.jpg`, or none. */
export function topArtist(
  name: string,
  plays: number,
  minutes: number,
  picture?: string,
): StatisticsTopItemResult {
  const item: ItemMapping = itemMapping({
    item_id: name,
    name,
    media_type: MediaType.ARTIST,
    image: picture
      ? {
          type: ImageType.THUMB,
          path: `https://img.example/${picture}.jpg`,
          provider: "library",
          remotely_accessible: true,
        }
      : null,
  });
  return { item, play_count: plays, listening_seconds: minutes * 60 };
}

/** The summary of a wrap whose tracks have no known length, so without listening time. */
export const untimedSummary = () => ({
  ...seasonalWrap().summary,
  total_listening_seconds: 0,
});

/**
 * A complete wrap of December to February, about 94 hours over 1,612 plays,
 * for tests that only care about a few of its fields.
 */
export function seasonalWrap(
  overrides: Partial<StatisticsSeasonalWrap> = {},
): StatisticsSeasonalWrap {
  return {
    summary: {
      period: "2026-12-01",
      period_start: localSeconds(2026, 11, 1),
      period_end: localSeconds(2027, 2, 1),
      total_listening_seconds: 338_520,
      total_plays: 1_612,
      unique_tracks: 486,
      unique_albums: 120,
      unique_artists: 173,
      top_genre: "Techno",
    },
    days_listened: 79,
    longest_streak: 23,
    busiest_day: { timestamp: "2027-01-15", value: 61 },
    top_artists: [
      topArtist("Jazzy Bazz", 268, 812, "jazzy"),
      topArtist("Joe Satriani", 141, 598, "joe"),
      topArtist("Nekfeu", 118, 402),
      topArtist("Laylow", 97, 321, "laylow"),
      topArtist("Dire Straits", 84, 396, "dire"),
    ],
    top_tracks: [
      topTrack("Hello", 41, "hello"),
      topTrack("Sun & Moon", 37, "sun"),
      topTrack("Opal", 33, "opal"),
      topTrack("Bloom", 30, "bloom"),
    ],
    genres: [
      { name: "Techno", value: 400 },
      { name: "House", value: 220 },
      { name: "Ambient", value: 120 },
      { name: "Jazz", value: 80 },
      { name: "Rock", value: 60 },
      { name: "Pop", value: 40 },
    ],
    // newest first, as the server sends them
    decades: [
      { name: "2020s", value: 900 },
      { name: "2010s", value: 300 },
      { name: "1990s", value: 120 },
      { name: "1980s", value: 40 },
    ],
    // mostly Friday and Sunday afternoons
    listening_activity: [
      { weekday: 0, hour: 8, value: 40 },
      { weekday: 2, hour: 13, value: 60 },
      { weekday: 4, hour: 16, value: 120 },
      { weekday: 4, hour: 17, value: 90 },
      { weekday: 5, hour: 22, value: 30 },
      { weekday: 6, hour: 15, value: 80 },
      { weekday: 6, hour: 16, value: 150 },
    ],
    ...overrides,
  };
}
