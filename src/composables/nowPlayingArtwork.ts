import { computed, ref } from "vue";
import { getMediaImageUrl } from "@/helpers/utils";
import { store } from "@/plugins/store";

/**
 * Composable that exposes a loadable artwork url for the current player's media, or none once it fails to load.
 */
export function useNowPlayingArtwork() {
  const failedArtworkUrl = ref<string>();

  const artworkUrl = computed(() => {
    const url = getMediaImageUrl(store.activePlayer?.current_media?.image_url);
    return url && url !== failedArtworkUrl.value ? url : undefined;
  });

  function markArtworkFailed() {
    failedArtworkUrl.value = artworkUrl.value;
  }

  return { artworkUrl, markArtworkFailed };
}
