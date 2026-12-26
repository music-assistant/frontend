<template>
  <div
    class="media-item-thumb relative aspect-square max-h-full max-w-full overflow-hidden"
    :class="{ rounded: rounded }"
    :style="containerStyle"
    :role="altText ? 'img' : undefined"
    :aria-label="altText || undefined"
  >
    <MediaImage
      class="absolute inset-0"
      :src="imgData"
      :alt="altText"
      :placeholder-src="lazySrc"
      fit="contain"
      placeholder-class="blur-[4px]"
      loading="lazy"
    >
      <template #placeholder>
        <div
          v-if="placeholderIcon"
          class="absolute inset-0 flex items-center justify-center bg-muted text-muted-foreground"
        >
          <component
            :is="placeholderIcon"
            class="size-[45%]"
            aria-hidden="true"
          />
        </div>
      </template>
    </MediaImage>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type {
  ItemMapping,
  MediaItemType,
  QueueItem,
} from "@/plugins/api/interfaces";
import { ImageType, MediaType } from "@/plugins/api/interfaces";
import {
  imgCoverDark,
  imgCoverLight,
} from "@/components/QualityDetailsBtn.vue";
import MediaImage from "@/components/MediaImage.vue";
import { getBrowseFolderIcon } from "@/helpers/browse_folder_icon";
import { getMediaTypeIcon } from "@/helpers/media_type_icon";
import { getImageThumbForItem } from "@/helpers/utils";
import { useProviderIcon } from "@/composables/useProviderIcon";
import { isDark } from "@/composables/useThemePreference";
import { getProviderRootDomain } from "@/plugins/api/helpers";

export interface Props {
  item?: MediaItemType | ItemMapping | QueueItem;
  size?: string | number;
  fallback?: string;
  rounded?: boolean;
  thumbnail?: boolean;
  scale?: number;
  alt?: string;
}

const props = withDefaults(defineProps<Props>(), {
  item: undefined,
  size: "100%",
  fallback: undefined,
  rounded: true,
  thumbnail: true,
  scale: 1,
  alt: undefined,
});

const sizeStyle = computed(() => {
  const size = props.size?.toString().trim();
  if (!size) return "100%";
  return /^\d+(?:\.\d+)?$/.test(size) ? `${size}px` : size;
});
const containerStyle = computed(() => ({
  width: sizeStyle.value,
  height: sizeStyle.value,
  transform: `scale(${props.scale})`,
  transformOrigin: "bottom left",
}));
const altText = computed(() => props.alt ?? props.item?.name ?? "");
const lazySrc = computed(() => (isDark.value ? imgCoverDark : imgCoverLight));

function getThumbSize() {
  if (typeof props.size === "number") {
    return props.size;
  } else if (props.thumbnail) {
    return 256;
  } else {
    return 0;
  }
}

const thumbSize = getThumbSize();

const fallbackImage = props.fallback ?? "";

// provider entries in the browse root show the provider icon
const { iconDataUri: providerIcon } = useProviderIcon(() =>
  getProviderRootDomain(props.item),
);

const imgData = computed(() =>
  props.item
    ? getImageThumbForItem(props.item, ImageType.THUMB, thumbSize) ||
      providerIcon.value ||
      fallbackImage
    : fallbackImage,
);

// without any image, the media type's menu icon stands in for the artwork
const placeholderIcon = computed(() => {
  if (imgData.value || !props.item) return undefined;
  const mediaType =
    "media_type" in props.item
      ? props.item.media_type
      : props.item.media_item?.media_type;
  if (mediaType === MediaType.FOLDER && "path" in props.item) {
    const folderIcon = getBrowseFolderIcon(props.item.path);
    if (folderIcon) return folderIcon;
  }
  return getMediaTypeIcon(mediaType);
});
</script>
