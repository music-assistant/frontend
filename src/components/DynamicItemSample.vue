<template>
  <div>
    <div class="flex items-center gap-3 px-4 pt-4">
      <div
        class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary"
      >
        <Shuffle :size="22" aria-hidden="true" />
      </div>
      <div>
        <div class="text-xl/8 font-medium">
          {{
            $t(
              isPlaylist
                ? "smart_playlist.dynamic_sample_heading"
                : isFiniteStation
                  ? "tracklist_heading"
                  : "dynamic_radio_heading",
            )
          }}
        </div>
        <div
          v-if="!isFiniteStation"
          class="text-sm text-foreground/60 dark:text-foreground/70"
        >
          {{ $t("smart_playlist.dynamic_sample_note") }}
        </div>
      </div>
    </div>

    <div class="px-4 pt-4">
      <Separator />
    </div>

    <div class="px-2 pt-5 pb-2">
      <template v-if="loading">
        <ListViewSkeleton v-for="n in 8" :key="'skeleton-list-' + n" />
      </template>

      <template v-else-if="tracks.length">
        <ListviewItem
          v-for="item in tracks"
          :key="item.uri"
          :item="item"
          :is-selected="false"
          :is-available="itemIsAvailable(item)"
          :is-playing="isPlaying(item)"
          :show-track-number="false"
          :show-provider="false"
          :show-favorite="false"
          :show-menu="item.is_playable"
        />
      </template>

      <Empty v-else class="border-none mt-2 mx-2">
        <EmptyMedia variant="icon">
          <Music2 class="h-5 w-5" />
        </EmptyMedia>
        <EmptyHeader>
          <EmptyTitle>{{ $t("smart_playlist.empty_title") }}</EmptyTitle>
          <EmptyDescription>
            {{
              $t(
                isPlaylist
                  ? "smart_playlist.empty_desc"
                  : "dynamic_radio_empty_desc",
              )
            }}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent v-if="isPlaylist && canEditRules">
          <Button variant="outline" size="sm" @click="emit('edit-rules')">
            <SlidersHorizontal class="h-3.5 w-3.5 mr-1.5" />
            {{ $t("smart_playlist.edit_rules") }}
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  </div>
</template>

<script setup lang="ts">
import ListviewItem from "@/components/ListviewItem.vue";
import ListViewSkeleton from "@/components/skeletons/ListViewSkeleton.vue";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Separator } from "@/components/ui/separator";
import { canEditPlaylistContents } from "@/helpers/playlist_access";
import { api } from "@/plugins/api";
import { itemIsAvailable } from "@/plugins/api/helpers";
import {
  MediaType,
  PlaybackState,
  Scope,
  type Audiobook,
  type MediaItemType,
  type Playlist,
  type PodcastEpisode,
  type Radio,
  type Track,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";
import { Music2, Shuffle, SlidersHorizontal } from "@lucide/vue";
import { computed, ref, watch } from "vue";

export interface Props {
  itemDetails: Playlist | Radio;
  provider: string;
}
const props = defineProps<Props>();
const emit = defineEmits<{ (e: "edit-rules"): void }>();

const isPlaylist = computed(
  () => props.itemDetails.media_type === MediaType.PLAYLIST,
);
// a finite static station (an AI Radio show) lists its whole tracklist; a finite
// dynamic one still returns a changing batch per fetch, so it stays a sample
const isFiniteStation = computed(
  () =>
    props.itemDetails.media_type === MediaType.RADIO &&
    !(props.itemDetails as Radio).is_dynamic &&
    (props.itemDetails as Radio).is_endless === false,
);
// editing the rules of a smart playlist changes the library
const canEditRules = computed(
  () =>
    isPlaylist.value &&
    authManager.hasScope(Scope.LIBRARY_WRITE) &&
    canEditPlaylistContents(
      props.itemDetails as Playlist,
      store.currentUser,
      authManager.hasScope(Scope.LIBRARY_MANAGE),
    ),
);

const loading = ref(true);
const tracks = ref<(Track | Radio | PodcastEpisode | Audiobook)[]>([]);

const loadSample = async function () {
  loading.value = true;
  try {
    // request a fresh evaluation: the overview should show a current sample rather than
    // a (possibly stale/empty) cached browse result.
    const result = isPlaylist.value
      ? await api.getPlaylistTracks(
          props.itemDetails.item_id,
          props.provider,
          false,
        )
      : await api.getRadioTracks(props.itemDetails.item_id, props.provider);
    // the provider returns a bounded sample for dynamic sources; cap defensively
    tracks.value = isFiniteStation.value ? result : result.slice(0, 25);
  } catch {
    tracks.value = [];
  } finally {
    loading.value = false;
  }
};

// reflect the currently playing track, like the rest of the app
const isPlaying = function (item: MediaItemType): boolean {
  if (store.activePlayer?.playback_state != PlaybackState.PLAYING) return false;
  const current = store.curQueueItem?.media_item;
  if (!current) return false;
  return item.item_id === current.item_id;
};

watch(
  () => [props.itemDetails.item_id, props.provider],
  (val) => {
    if (val[0]) loadSample();
  },
  { immediate: true },
);
</script>

<style scoped>
.col-2 {
  width: 50%;
  max-width: 50%;
  flex-basis: 50%;
  padding: 8px;
}
.col-3 {
  width: 33.3%;
  max-width: 33.3%;
  flex-basis: 33.3%;
  padding: 8px;
}
.col-4 {
  width: 25%;
  max-width: 25%;
  flex-basis: 25%;
  padding: 8px;
}
.col-5 {
  width: 20%;
  max-width: 20%;
  flex-basis: 20%;
  padding: 8px;
}
.col-6 {
  width: 16.6%;
  max-width: 16.6%;
  flex-basis: 16.6%;
  padding: 8px;
}
.col-7 {
  width: 14.2%;
  max-width: 14.2%;
  flex-basis: 14.2%;
  padding: 8px;
}
.col-8 {
  width: 12.5%;
  max-width: 12.5%;
  flex-basis: 12.5%;
  padding: 8px;
}
.col-9 {
  width: 11.1%;
  max-width: 11.1%;
  flex-basis: 11.1%;
  padding: 8px;
}
.col-10 {
  width: 10%;
  max-width: 10%;
  flex-basis: 10%;
  padding: 8px;
}
</style>
