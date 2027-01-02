import { useCollectionMetadata } from "@/composables/useCollectionMetadata";
import type { LoadDataParams } from "@/composables/useItemsListing";
import { api } from "@/plugins/api";
import { getCollectionMediaTypeFromItemId } from "@/plugins/api/helpers";
import {
  MediaType,
  type MediaCollection,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { computed, ref, watch } from "vue";

interface CollectionRef {
  itemId: string;
  provider: string;
}

type CollectionLoader = (
  ...args: Parameters<typeof api.getAudiobookCollection>
) => Promise<MediaCollection<MediaItemType>>;

const COLLECTION_LOADERS: Partial<Record<MediaType, CollectionLoader>> = {
  [MediaType.AUDIOBOOK]: (...args) => api.getAudiobookCollection(...args),
  [MediaType.PLAYLIST]: (...args) => api.getPlaylistCollection(...args),
};

export function useCollectionDetails(collection: () => CollectionRef) {
  const itemDetails = ref<MediaCollection<MediaItemType>>();
  useCollectionMetadata(() => (itemDetails.value ? [itemDetails.value] : []));
  const collectionMediaType = computed(() =>
    getCollectionMediaTypeFromItemId(collection().itemId),
  );

  watch(
    () => [collection().itemId, collection().provider] as const,
    () => {
      itemDetails.value = undefined;
    },
  );

  const loadCollectionItems = async (
    params: LoadDataParams,
  ): Promise<MediaItemType[]> => {
    const getCollection = COLLECTION_LOADERS[collectionMediaType.value];
    if (!getCollection) return [];
    const { itemId, provider } = collection();
    if (!itemDetails.value) {
      const snapshot = await getCollection(itemId, undefined, 0);
      if (itemId !== collection().itemId || provider !== collection().provider)
        return [];
      itemDetails.value = snapshot;
    }
    const page = await getCollection(
      itemId,
      params.search,
      params.limit,
      params.offset,
      params.favoritesOnly || undefined,
    );
    return page.items;
  };

  return { itemDetails, collectionMediaType, loadCollectionItems };
}
