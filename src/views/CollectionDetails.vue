<template>
  <section ref="pageRoot">
    <CollectionHero :item="itemDetails" />
    <ItemsListing
      :key="`${provider}:${itemId}`"
      :itemtype="collectionMediaType"
      :parent-item="itemDetails"
      :show-refresh-button="false"
      library-toolbar
      :show-count="false"
      detail-row
      :load-paged-data="loadCollectionItems"
      :title="title"
      :empty-message="emptyMessage"
      :allow-collapse="false"
      restore-state="back"
    />
  </section>
</template>

<script setup lang="ts">
import CollectionHero from "@/components/collection/CollectionHero.vue";
import ItemsListing from "@/components/ItemsListing.vue";
import { useCollectionDetails } from "@/composables/useCollectionDetails";
import { useHistoryScrollRestore } from "@/composables/useHistoryScrollRestore";
import { MediaType } from "@/plugins/api/interfaces";
import { computed, ref, watch } from "vue";
import { $t } from "@/plugins/i18n";

export interface Props {
  itemId: string;
  provider: string;
}
const props = defineProps<Props>();
const { itemDetails, collectionMediaType, loadCollectionItems } =
  useCollectionDetails(() => props);
const pageRoot = ref<HTMLElement>();
const { startAtTop } = useHistoryScrollRestore(pageRoot);

// a subfolder opens in this same view
watch(() => itemDetails.value?.uri, startAtTop);

const title = computed(() => {
  if (collectionMediaType.value === MediaType.AUDIOBOOK) {
    return $t("audiobooks_in_series");
  }
  if (collectionMediaType.value === MediaType.PLAYLIST) {
    return $t("playlists_in_folder");
  }
  return "";
});

const emptyMessage = computed(() => {
  if (collectionMediaType.value === MediaType.AUDIOBOOK) {
    return $t("series_no_audiobooks");
  }
  if (collectionMediaType.value === MediaType.PLAYLIST) {
    return $t("folder_no_playlists");
  }
  return "";
});
</script>
