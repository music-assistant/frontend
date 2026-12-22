<template>
  <span v-if="item.media_type == MediaType.FOLDER" class="v-list-item-title">
    <span>{{ getBrowseFolderName(item as BrowseFolder) }}</span>
  </span>
  <span
    v-else
    :class="{ 'is-playing': isPlaying }"
    class="v-list-item-title album-track-title"
  >
    {{ displayName }}
    <span v-if="'version' in item && item.version"> ({{ item.version }}) </span>
    <span v-if="releaseYear"> ({{ releaseYear }}) </span>
  </span>
  <!-- explicit icon -->
  <template
    v-if="
      'metadata' in item &&
      item.metadata &&
      parseBool(item.metadata.explicit || false)
    "
  >
    <Tooltip>
      <TooltipTrigger as-child>
        <span
          :aria-label="t('tooltip.explicit')"
          tabindex="0"
          class="explicit-icon-align"
        >
          <ExplicitIcon
            class="inline-block size-6 shrink-0 scale-90 align-middle [&_text]:fill-background"
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>
        <span>{{ $t("tooltip.explicit") }}</span>
      </TooltipContent>
    </Tooltip>
  </template>
</template>

<script setup lang="ts">
import ExplicitIcon from "@/components/icons/ExplicitIcon.vue";
import { parseBool } from "@/helpers/parse";
import { getBrowseFolderName, getTrackReleaseYear } from "@/helpers/utils";
import {
  MediaType,
  type BrowseFolder,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

// properties
export interface Props {
  displayName?: string;
  item: MediaItemType;
  parentItem?: MediaItemType;
  isPlaying?: boolean;
}

// global refs
const { t } = useI18n();

const props = withDefaults(defineProps<Props>(), {
  displayName: "",
  parentItem: undefined,
  isPlaying: false,
});

const releaseYear = computed(() =>
  getTrackReleaseYear(props.item, props.parentItem),
);
</script>

<style scoped>
.album-track-title {
  font-size: 0.9375rem;
  font-weight: 500;
  white-space: normal;
  overflow: hidden;
  display: -webkit-inline-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  vertical-align: middle;
}

/* Vertically center the explicit icon against the title in the album track view. */
.explicit-icon-align {
  display: inline-flex;
  vertical-align: middle;
  margin-left: 12px;
}
</style>
