// Per-row "include next in collection" switch, keyed by row id -- mirrors rowHidePlayed.ts.
import { setUserPreference } from "@/composables/userPreferences";
import {
  RecommendationFolderType,
  type RecommendationFolder,
} from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";

const NEXT_IN_COLLECTION_PREFERENCE_PREFIX =
  "discover.includeNextInCollection.";

export function rowNextInCollectionKey(rowId: string): string {
  return `${NEXT_IN_COLLECTION_PREFERENCE_PREFIX}${rowId}`;
}

/** Set whether the given row lists the next audiobook of collections with a finished one. */
export async function setRowNextInCollection(
  rowId: string,
  include: boolean,
): Promise<void> {
  await setUserPreference(rowNextInCollectionKey(rowId), include);
}

/** Whether to offer the switch; a timeline row has no filter control. */
export function rowSupportsNextInCollection(
  folder: RecommendationFolder,
): boolean {
  return (
    !!folder.supports_include_next_in_collection &&
    folder.type !== RecommendationFolderType.TIMELINE
  );
}

/** Whether the given row lists the next audiobook of collections with a finished one. */
export function rowIncludesNextInCollection(
  folder: RecommendationFolder,
  rowId: string,
): boolean {
  return (
    rowSupportsNextInCollection(folder) &&
    store.currentUser?.preferences?.[rowNextInCollectionKey(rowId)] === true
  );
}
