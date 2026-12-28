import type { GenreTag, GenreTagGenre } from "@/plugins/api/interfaces";

export function genreTagGenre(
  overrides: Partial<GenreTagGenre> = {},
): GenreTagGenre {
  return {
    genre_id: 1,
    name: "Rock",
    translation_key: null,
    via: "alias",
    ...overrides,
  };
}

export function genreTag(overrides: Partial<GenreTag> = {}): GenreTag {
  const excluded = overrides.excluded ?? { track: 0, album: 0, artist: 0 };
  const { album, artist } = excluded;
  // the excluded items are part of the counts
  const count = overrides.count ?? Math.max(1, excluded.track + album + artist);
  return {
    tag: "Hard Rock",
    count,
    counts: { track: count - album - artist, album, artist },
    genres: [genreTagGenre()],
    status: "mapped",
    excluded,
    ...overrides,
  };
}
