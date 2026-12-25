import {
  CollectionType,
  MediaType,
  type MediaCollection,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { withUri } from "./mediaItem";

/** A complete audiobook series payload with overrides for the fields under test. */
export function collection<M extends MediaItemType>(
  overrides: Partial<MediaCollection<M>> = {},
): MediaCollection<M> {
  return withUri<Omit<MediaCollection<M>, "uri">>({
    item_id: "audiobook___Series",
    provider: "library",
    name: "Series",
    version: "",
    external_ids: [],
    is_playable: true,
    media_type: MediaType.COLLECTION,
    provider_mappings: [],
    metadata: {
      total_items: null,
      duration: null,
      fully_played: null,
      in_progress: null,
    },
    favorite: null,
    items: [],
    collection_type: CollectionType.SERIES,
    ...overrides,
  });
}
