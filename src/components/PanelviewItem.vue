<template>
  <EditorialMediaCard
    fluid
    :item="item"
    :is-available="isAvailable"
    :is-selected="isSelected"
    :show-checkboxes="showCheckboxes"
    :is-playing="isPlaying"
    :disable-play-button="disablePlayButton"
    :parent-item="parentItem"
    :sort-by="sortBy"
    :sort-field="sortField"
    :sort-direction="sortDirection"
    @select="(i, selected) => emit('select', i as MediaItemType, selected)"
  >
    <template v-if="showActions" #actions>
      <div class="@container">
        <div
          class="mt-2 flex h-8 items-center gap-2.5 @max-[150px]:hidden"
          @click.stop
        >
          <ExplicitIcon
            v-if="
              'metadata' in item && parseBool(item.metadata.explicit || false)
            "
            class="size-[30px] shrink-0 scale-90 [&_text]:fill-background"
            :aria-label="$t('tooltip.explicit')"
            aria-hidden="false"
            role="img"
          />
          <!-- hi res icon -->
          <span
            v-if="HiResDetails"
            :class="isDark ? 'hiresicon' : 'hiresiconinverted'"
          >
            <img :src="iconHiRes" width="30" alt="" />
            <v-tooltip activator="parent" location="bottom">
              {{ HiResDetails }}
            </v-tooltip>
          </span>
          <!-- disc/track number-->
          <span
            v-if="
              showTrackNumber && 'track_number' in item && item.track_number
            "
            class="track-no"
          >
            <v-icon size="small" icon="mdi-music-circle-outline" />
            <span v-if="item.disc_number">{{ item.disc_number }}/</span
            >{{ item.track_number }}
          </span>
          <!-- position-->
          <span
            v-else-if="'position' in item && item.position"
            class="track-no"
          >
            <v-icon size="small" icon="mdi-music-circle-outline" />
            {{ item.position }}
          </span>
          <FavouriteButton
            v-if="
              getBreakpointValue('bp3') &&
              canHoldFavorite(item) &&
              canEditLibrary
            "
            :item="item"
          />
          <v-spacer />
          <Button
            variant="ghost-icon"
            class="size-10 rounded-full opacity-60 hover:opacity-100"
            :aria-label="menuButtonLabel"
            @click.stop="onMenu"
          >
            <EllipsisVertical class="size-6" />
          </Button>
        </div>
      </div>
    </template>
  </EditorialMediaCard>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import EditorialMediaCard from "@/components/discover/EditorialMediaCard.vue";
import FavouriteButton from "@/components/FavoriteButton.vue";
import ExplicitIcon from "@/components/icons/ExplicitIcon.vue";
import { isDark } from "@/composables/useThemePreference";
import { canHoldFavorite } from "@/helpers/favorites";
import { handleMenuBtnClick } from "@/helpers/media_item_actions";
import { parseBool } from "@/helpers/parse";
import {
  ContentType,
  SortDirection,
  SortField,
  Scope,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { getBreakpointValue } from "@/plugins/breakpoint";
import { $t } from "@/plugins/i18n";
import { EllipsisVertical } from "@lucide/vue";
import { computed } from "vue";
import { iconHiRes } from "./QualityDetailsBtn.vue";

export interface Props {
  item: MediaItemType;
  size?: number;
  isSelected: boolean;
  showCheckboxes?: boolean;
  showMediaType?: boolean;
  showActions?: boolean;
  showTrackNumber?: boolean;
  isAvailable?: boolean;
  isPlaying?: boolean;
  disablePlayButton?: boolean;
  parentItem?: MediaItemType;
  sortBy?: string;
  sortField?: SortField;
  sortDirection?: SortDirection;
}
const compProps = withDefaults(defineProps<Props>(), {
  size: 200,
  showCheckboxes: false,
  showActions: false,
  showTrackNumber: false,
  showMediaType: false,
  isAvailable: true,
  disablePlayButton: false,
  parentItem: undefined,
  sortBy: undefined,
  sortField: undefined,
  sortDirection: undefined,
});

// favouring an item changes the library
const canEditLibrary = computed(() =>
  authManager.hasScope(Scope.LIBRARY_WRITE),
);

const emit = defineEmits<{
  (e: "select", item: MediaItemType, selected: boolean): void;
}>();

const menuButtonLabel = computed(
  () => `${$t("more_options")}: ${compProps.item.name}`,
);

// computed: hi-res audio details (kHz/bit-depth) for lossless formats
const HiResDetails = computed(() => {
  if (!("provider_mappings" in compProps.item)) return "";
  for (const prov of compProps.item.provider_mappings) {
    if (prov.audio_format.content_type == undefined) continue;
    if (
      ![
        ContentType.DSF,
        ContentType.FLAC,
        ContentType.AIFF,
        ContentType.WAV,
      ].includes(prov.audio_format.content_type)
    )
      continue;
    if (
      prov.audio_format.sample_rate > 48000 ||
      prov.audio_format.bit_depth > 16
    ) {
      return `${prov.audio_format.sample_rate / 1000}kHz ${
        prov.audio_format.bit_depth
      } bits`;
    }
  }
  return "";
});

const onMenu = function (evt: MouseEvent) {
  handleMenuBtnClick(
    compProps.item,
    evt.clientX,
    evt.clientY,
    compProps.parentItem,
    true,
    compProps.sortBy,
    compProps.sortField,
    compProps.sortDirection,
  );
};
</script>

<style scoped>
.track-no {
  display: inline-flex;
  align-items: center;
  font-size: 13px;
  color: rgba(var(--v-theme-on-surface), 0.6);
}
.hiresicon {
  margin-right: 10px;
}
.hiresiconinverted {
  margin-right: 10px;
  filter: invert(100%);
}
</style>
