import type { Playlist } from "@/plugins/api/interfaces";

// Names can come from file systems that store accents decomposed, so compare
// them in one form.
const normalizeName = (name: string): string =>
  name.normalize("NFC").trim().toLowerCase();

/** The playlists with exactly this name, ignoring case and surrounding spaces. */
export const findPlaylistsByName = (
  playlists: Playlist[],
  name: string,
): Playlist[] => {
  const wanted = normalizeName(name);
  return playlists.filter(
    (playlist) => normalizeName(playlist.name) === wanted,
  );
};
