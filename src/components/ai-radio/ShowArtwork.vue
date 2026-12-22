<template>
  <img
    v-if="uploadedImageUrl"
    :src="uploadedImageUrl"
    :alt="alt"
    class="size-full object-cover"
  />
  <MediaItemThumb
    v-else-if="artworkPlaylist"
    :item="artworkPlaylist"
    :size="SHOW_ARTWORK_SIZE"
    :rounded="false"
    class="size-full"
  />
  <div
    v-else
    class="flex size-full items-center justify-center"
    :style="{ background: bannerBackground }"
  >
    <!-- the AI Radio icon of the navigation menu -->
    <Sparkles
      class="size-[40%] text-white/55 drop-shadow-[0_2px_8px_rgba(0,0,0,0.25)]"
      aria-hidden="true"
    />
  </div>
</template>

<script setup lang="ts">
import { bannerBackground } from "@/components/discover/editorialArtwork";
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import { getMediaItemImage, getMediaItemImageUrl } from "@/helpers/utils";
import type { MediaItemImage, Playlist } from "@/plugins/api/interfaces";
import { Sparkles } from "@lucide/vue";
import { computed } from "vue";

const SHOW_ARTWORK_SIZE = 320;

const props = defineProps<{
  image?: MediaItemImage;
  playlist?: Playlist;
  alt?: string;
}>();

const uploadedImageUrl = computed(() =>
  props.image ? getMediaItemImageUrl(props.image, SHOW_ARTWORK_SIZE) : "",
);

// a playlist without artwork leaves the show to the AI Radio icon
const artworkPlaylist = computed(() =>
  props.playlist && getMediaItemImage(props.playlist)
    ? props.playlist
    : undefined,
);
</script>
