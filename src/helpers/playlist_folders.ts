import type { Playlist } from "@/plugins/api/interfaces";

import { $t } from "@/plugins/i18n";

/** The folder filter value for playlists filed nowhere (the empty name). */
export const UNFILED_FOLDER = "";

/**
 * Whether a playlist carries a folder name. Listings omit a null folder, so
 * an absent key reads as unfiled.
 */
export function isFiledPlaylist(playlist: Pick<Playlist, "folder">): boolean {
  return !!playlist.folder?.trim();
}

/** The folder filter's options: every folder in use, then "Unfiled" last. */
export function folderFilterOptions(
  folderNames: string[],
): { label: string; value: string }[] {
  return [
    ...folderNames.map((name) => ({ label: name, value: name })),
    { label: $t("playlist_folder.unfiled"), value: UNFILED_FOLDER },
  ];
}
