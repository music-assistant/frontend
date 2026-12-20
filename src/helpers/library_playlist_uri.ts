const LIBRARY_PLAYLIST_URI = /^library:\/\/playlist\/(\d+)$/;

/**
 * The URI a smart playlist rule stores for a library playlist, as the server
 * resolves it: `library://playlist/<id>`.
 *
 * @param id - The playlist's numeric library id.
 */
export function libraryPlaylistUri(id: number): string {
  return `library://playlist/${id}`;
}

/**
 * The numeric library id in a `library://playlist/<id>` URI.
 *
 * @param uri - A media item URI.
 * @returns The id, or undefined for any URI that is not a library playlist.
 */
export function parseLibraryPlaylistId(uri: string): number | undefined {
  const match = LIBRARY_PLAYLIST_URI.exec(uri);
  return match ? Number(match[1]) : undefined;
}
