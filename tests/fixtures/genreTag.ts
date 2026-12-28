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
  const count = overrides.count ?? 1;
  return {
    tag: "Hard Rock",
    count,
    counts: { track: count, album: 0, artist: 0 },
    genres: [genreTagGenre()],
    status: "mapped",
    excluded: { track: 0, album: 0, artist: 0 },
    ...overrides,
  };
}
