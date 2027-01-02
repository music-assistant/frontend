<template>
  <DetailHero
    :item="item"
    :backdrop="backdrop"
    blur-backdrop
    :editable-rows="false"
  >
    <!-- the stack of covers carries its own shape and shadow -->
    <template v-if="item" #cover>
      <MediaCollectionThumb :item="item" />
    </template>

    <template v-if="item && parentFolders.length" #title>
      <nav :aria-label="$t('breadcrumb')" class="min-w-0">
        <ol
          class="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-sm text-white/85 [text-shadow:0_1px_6px_rgba(0,0,0,0.5)]"
        >
          <li
            v-for="folder in parentFolders"
            :key="folder.itemId"
            class="flex min-w-0 items-center gap-1"
          >
            <RouterLink
              :to="detailRoute({ ...item, item_id: folder.itemId })"
              class="min-w-0 truncate text-inherit hover:underline"
            >
              {{ folder.title }}
            </RouterLink>
            <ChevronRight :size="14" class="flex-none" aria-hidden="true" />
          </li>
        </ol>
      </nav>
      <DetailHeroTitle :item="item" />
    </template>

    <template v-if="item" #meta>
      <AudiobookCredits
        v-if="audiobooks"
        :authors="authors"
        :narrators="narrators"
      />
      <DetailHeroFacts
        :icon="audiobooks ? BookAudio : ListMusic"
        :facts="facts"
      />
    </template>

    <template v-if="item" #actions>
      <DetailHeroPlayButton :item="item" />
      <DetailHeroPlayedState v-if="playedState" :item="item" />
    </template>
  </DetailHero>
</template>

<script setup lang="ts">
import AudiobookCredits from "@/components/audiobook/AudiobookCredits.vue";
import DetailHero from "@/components/details/DetailHero.vue";
import DetailHeroFacts from "@/components/details/DetailHeroFacts.vue";
import DetailHeroPlayButton from "@/components/details/DetailHeroPlayButton.vue";
import DetailHeroPlayedState from "@/components/details/DetailHeroPlayedState.vue";
import DetailHeroTitle from "@/components/details/DetailHeroTitle.vue";
import MediaCollectionThumb from "@/components/MediaCollectionThumb.vue";
import { detailRoute } from "@/helpers/author_narrator";
import { collectionLabelKey } from "@/helpers/collection";
import { formatTotalDuration } from "@/helpers/duration";
import { getPlayedState } from "@/helpers/played_state";
import {
  getAudiobookCollectionArtists,
  getImageThumbForItem,
} from "@/helpers/utils";
import {
  getCollectionFolder,
  getCollectionMediaTypeFromItemId,
} from "@/plugins/api/helpers";
import {
  ImageType,
  MediaType,
  type Audiobook,
  type MediaCollection,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { BookAudio, ChevronRight, ListMusic } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink } from "vue-router";

export interface Props {
  item?: MediaCollection<MediaItemType>;
}
const props = defineProps<Props>();

const audiobooks = computed(() =>
  props.item &&
  getCollectionMediaTypeFromItemId(props.item.item_id) === MediaType.AUDIOBOOK
    ? (props.item as MediaCollection<Audiobook | MediaCollection<Audiobook>>)
    : undefined,
);

const parentFolders = computed(() =>
  props.item
    ? (getCollectionFolder(props.item)?.levels.slice(0, -1) ?? [])
    : [],
);

// no button follows the badge, so an unplayed collection leaves the play button its room
const playedState = computed(() =>
  props.item ? getPlayedState(props.item) : undefined,
);

// the first cover of the stack is blurred behind the hero
const backdrop = computed(() =>
  getImageThumbForItem(props.item, ImageType.THUMB),
);

const authors = computed(() =>
  audiobooks.value
    ? getAudiobookCollectionArtists(audiobooks.value, (book) => book.authors)
    : [],
);

const narrators = computed(() =>
  audiobooks.value
    ? getAudiobookCollectionArtists(audiobooks.value, (book) => book.narrators)
    : [],
);

// "Series · 5 audiobooks · 42 h 10 min", without whatever is unknown
const facts = computed(() => {
  if (!props.item) return [];
  const parts = [$t(collectionLabelKey(props.item))];
  const count = props.item.metadata.total_items;
  if (count) {
    const countKey = audiobooks.value ? "n_audiobooks" : "n_playlists";
    parts.push($t(countKey, count, { named: { count } }));
  }
  const duration = props.item.metadata.duration;
  if (duration) parts.push(formatTotalDuration(duration));
  return parts;
});
</script>
