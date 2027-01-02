import {
  CollectionType,
  MediaType,
  type ItemMapping,
  type MediaCollection,
  type MediaItemType,
  type MediaItemTypeOrItemMapping,
} from "@/plugins/api/interfaces";

/** The items of a collection in order, with those of its subfolders. */
export function flattenCollection<M extends MediaItemType>(
  collection: MediaCollection<M | MediaCollection<M>>,
): M[] {
  return collection.items.flatMap((item) =>
    item.media_type === MediaType.COLLECTION
      ? flattenCollection(item as MediaCollection<M>)
      : [item as M],
  );
}

/** Whether an item is a folder of playlists, by the media type its item id starts with. */
export function isPlaylistFolder(item: MediaItemTypeOrItemMapping): boolean {
  return (
    item.media_type === MediaType.COLLECTION &&
    item.item_id.startsWith(`${MediaType.PLAYLIST}___`)
  );
}

/** The translation key of what a collection is called: a series, folder or collection. */
export function collectionLabelKey(item: MediaItemType | ItemMapping): string {
  const type =
    "collection_type" in item ? item.collection_type : CollectionType.UNKNOWN;
  return type === CollectionType.UNKNOWN ? CollectionType.COLLECTION : type;
}
