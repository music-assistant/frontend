<template>
  <section ref="pageRoot" class="podcast-episode-details">
    <PodcastEpisodeHero
      :item="itemDetails"
      :parent-podcast="episodePodcast"
      :backdrop="backdrop.url"
      :blur-backdrop="backdrop.blurred"
      :show-steppers="siblings.length > 1"
      :has-previous="!!previousEpisode"
      :has-next="!!nextEpisode"
      :show-transcript="showTranscriptButton"
      @previous="openEpisode(previousEpisode)"
      @next="openEpisode(nextEpisode)"
      @transcript="openTranscript"
      @edit-rows="rowsEditorOpen = true"
    />

    <template v-if="itemDetails">
      <template v-for="rowId in visibleRows" :key="rowId">
        <DetailTextRow
          v-if="rowId === 'about' && itemDetails.metadata.description"
          :title="$t('about_episode')"
          :text="itemDetails.metadata.description"
          :dialog-title="itemDetails.name"
          markdown
          :lines="4"
          @edit-rows="rowsEditorOpen = true"
        />

        <!-- episode chapters, with the user's bookmarks inside them -->
        <Chapters
          v-else-if="rowId === 'chapters'"
          :item-details="itemDetails"
        />

        <!-- keyed per episode: a listing already loading drops a reload request, so
        clicking through episodes quickly would leave the previous episode's list.
        it waits for the podcast lookup so it opens with that podcast's settings -->
        <ItemsListing
          v-else-if="rowId === 'episodes' && podcastChecked"
          :key="episodeKey"
          itemtype="podcastepisodes"
          :parent-item="episodePodcast"
          :refresh-on-parent-update="true"
          :show-provider="false"
          :show-favorites-only-filter="false"
          :show-hide-fully-played-filter="true"
          :show-track-number="true"
          :show-refresh-button="false"
          :sort-listing="ListingType.PODCAST_EPISODES"
          library-toolbar
          :show-count="false"
          :load-paged-data="loadOtherEpisodes"
          :title="$t('other_episodes')"
          detail-row
          :hide-on-empty="true"
          :allow-collapse="true"
          :path="`podcast.${podcastKey}`"
          restore-state="back"
        />
      </template>
    </template>
    <RowsEditor
      v-if="itemDetails"
      v-model:open="rowsEditorOpen"
      :item="itemDetails"
      :registry="podcastEpisodeRows"
      :available-ids="availableRows"
      :row-meta="rowMeta"
      :subtitle="$t('edit_rows_subtitle_podcast_episode')"
    />

    <Dialog v-model:open="showTranscript">
      <DialogContent class="sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{{ $t("transcript") }}</DialogTitle>
          <DialogDescription>{{ itemDetails?.name }}</DialogDescription>
        </DialogHeader>
        <div class="transcript-body">
          <div v-if="transcriptLoading" class="transcript-status">
            <Spinner class="size-6" />
            <div>{{ $t("transcript_loading") }}</div>
          </div>
          <div v-else-if="!transcript" class="transcript-status">
            {{ $t("transcript_unavailable") }}
          </div>
          <div v-else class="transcript-text">{{ transcript }}</div>
        </div>
        <DialogFooter>
          <Button @click="showTranscript = false">{{ $t("close") }}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
</template>

<script setup lang="ts">
import Chapters from "@/components/Chapters.vue";
import DetailTextRow from "@/components/details/DetailTextRow.vue";
import RowsEditor from "@/components/details/RowsEditor.vue";
import ItemsListing, {
  type LoadDataParams,
} from "@/components/ItemsListing.vue";
import { heroBackdrop, type HeroBackdrop } from "@/helpers/hero_backdrop";
import PodcastEpisodeHero from "@/components/podcast/PodcastEpisodeHero.vue";
import {
  PODCAST_EPISODE_ROWS,
  podcastEpisodeRows,
  type PodcastEpisodeRowId,
} from "@/components/podcast/podcastEpisodeRows";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useHistoryScrollRestore } from "@/composables/useHistoryScrollRestore";
import { api } from "@/plugins/api";
import {
  EventType,
  ListingType,
  type EventMessage,
  type PlaylogUpdate,
  type Podcast,
  type PodcastEpisode,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";

export interface Props {
  itemId: string;
  provider: string;
}
const props = defineProps<Props>();

const router = useRouter();

const episodeKey = computed(() => `${props.provider}.${props.itemId}`);

const itemDetails = ref<PodcastEpisode>();
// all episodes of the podcast, in its own order, for the steppers
const siblings = ref<PodcastEpisode[]>([]);
// the podcast itself, which the listing rows need for their play actions
const parentPodcast = ref<Podcast>();
// the episode whose podcast lookup has finished
const checkedEpisodeKey = ref<string>();
const showTranscript = ref(false);
const transcript = ref<string | null>(null);
const transcriptLoaded = ref(false);
const transcriptLoading = ref(false);
const rowsEditorOpen = ref(false);
const pageRoot = ref<HTMLElement>();
const { startAtTop } = useHistoryScrollRestore(pageRoot);

// every row applies to every episode; the editor lists the same set
const availableRows = PODCAST_EPISODE_ROWS.map((row) => row.id);

// reads the user's preferences from the store, so the page follows the editor
const visibleRows = computed(() => {
  const { order, hidden } = podcastEpisodeRows.resolve(availableRows);
  return order.filter((rowId) => !hidden.has(rowId));
});

// how many other episodes the podcast holds, for the editor's meta line;
// siblings counts this episode too, and still holds the previous podcast's
// episodes until this episode's podcast is checked
const rowMeta = computed<Partial<Record<PodcastEpisodeRowId, string>>>(() => {
  const count = siblings.value.length - 1;
  return {
    episodes:
      podcastChecked.value && count >= 0
        ? $t("n_episodes", count, { named: { count } })
        : undefined,
  };
});

// the episodes listing reloads as soon as the route changes, a moment before
// the new details arrive; sharing the request keeps the two on one episode
let detailsRequest: Promise<PodcastEpisode> | undefined;

// A provider that cannot tell reports null, in which case the transcript is
// worth offering: the episode itself is the only place left to find out.
const showTranscriptButton = computed(
  () => itemDetails.value?.metadata.has_transcript !== false,
);

// the sort and view choices belong to the podcast, so every episode of it opens
// the listing the same way as the podcast page's own episode listing
const podcastKey = computed(() => {
  const podcast = episodePodcast.value ?? itemDetails.value?.podcast;
  return podcast ? `${podcast.item_id}.${podcast.provider}` : "";
});

const podcastChecked = computed(
  () => checkedEpisodeKey.value === episodeKey.value,
);

// the listing opens newest first, so the steppers follow that same order and the
// right arrow always lands on the row below. changing the sort in the listing
// moves it away from the steppers, which stay on the podcast's own order
const orderedSiblings = computed(() =>
  [...siblings.value].sort((a, b) => b.position - a.position),
);

const currentIndex = computed(() =>
  orderedSiblings.value.findIndex(
    (episode) => episode.item_id === itemDetails.value?.item_id,
  ),
);

const previousEpisode = computed(() =>
  currentIndex.value > 0
    ? orderedSiblings.value[currentIndex.value - 1]
    : undefined,
);

const nextEpisode = computed(() =>
  currentIndex.value >= 0
    ? orderedSiblings.value[currentIndex.value + 1]
    : undefined,
);

// the loaded podcast, only while it is the one the shown episode belongs to
const episodePodcast = computed(() => {
  const episode = itemDetails.value;
  const podcast = parentPodcast.value;
  return episode && podcast && isPodcastOf(podcast, episode)
    ? podcast
    : undefined;
});

// the podcast's own artwork once it is loaded for this episode, else what the
// episode carries of it
const backdrop = computed<HeroBackdrop>(() => {
  const episode = itemDetails.value;
  if (!episode) return { blurred: false };
  return heroBackdrop(episode, episodePodcast.value ?? episode.podcast);
});

const openEpisode = function (episode?: PodcastEpisode) {
  if (!episode) return;
  router.push({
    name: "podcast_episode",
    params: { itemId: episode.item_id, provider: episode.provider },
  });
};

const loadOtherEpisodes = async function (
  params: LoadDataParams,
): Promise<PodcastEpisode[]> {
  const requested = detailsRequest;
  const episode = await requested?.catch(() => undefined);
  if (!episode || requested !== detailsRequest) return [];
  return await api.getPodcastEpisodes(
    episode.podcast.item_id,
    episode.podcast.provider,
    params.hideFullyPlayed ? false : undefined,
    params.search,
    params.limit,
    params.offset,
    params.sortField,
    params.sortDirection,
    episode.item_id,
  );
};

const openTranscript = async function () {
  showTranscript.value = true;
  if (transcriptLoaded.value || transcriptLoading.value) return;
  transcriptLoading.value = true;
  const requested = detailsRequest;
  try {
    // the server renders the cues as readable text, so this arrives without timestamps
    const [text] = await api.getPodcastEpisodeTranscript(
      props.itemId,
      props.provider,
    );
    // stepping away while this was in flight leaves it for that route load
    if (requested !== detailsRequest) return;
    transcript.value = text;
    transcriptLoaded.value = true;
  } catch (error) {
    console.error("Failed to fetch podcast transcript:", error);
  } finally {
    if (requested === detailsRequest) transcriptLoading.value = false;
  }
};

watch(
  () => [props.itemId, props.provider],
  async ([itemId, provider]) => {
    if (!itemId) return;
    transcript.value = null;
    transcriptLoaded.value = false;
    transcriptLoading.value = false;
    showTranscript.value = false;
    rowsEditorOpen.value = false;
    checkedEpisodeKey.value = undefined;
    const details = (detailsRequest = api.getPodcastEpisode(itemId, provider));
    const episodes = details
      .then((episode) =>
        api.getPodcastEpisodes(
          episode.podcast.item_id,
          episode.podcast.provider,
          undefined,
          undefined,
          0,
        ),
      )
      // an episode listing we cannot fetch leaves the steppers empty rather
      // than failing the page
      .catch(() => []);
    const episode = await details.catch((error) => {
      console.error("Failed to fetch podcast episode:", error);
      return undefined;
    });
    // a quick click through the steppers can move on while these are in flight
    if (details !== detailsRequest) return;
    // an episode that failed to load must not leave the previous one shown
    itemDetails.value = episode;
    if (!episode) return;
    // only fetched when the podcast itself changes, so stepping through the
    // episodes of one podcast does not keep asking for it
    const podcastRequest =
      parentPodcast.value && isPodcastOf(parentPodcast.value, episode)
        ? Promise.resolve(parentPodcast.value)
        : api
            .getPodcast(episode.podcast.item_id, episode.podcast.provider)
            .catch(() => undefined);
    const [siblingEpisodes, podcast] = await Promise.all([
      episodes,
      podcastRequest,
    ]);
    if (details !== detailsRequest) return;
    siblings.value = siblingEpisodes;
    parentPodcast.value = podcast;
    checkedEpisodeKey.value = episodeKey.value;
  },
  { immediate: true },
);

onMounted(() => {
  // marking the episode (un)played or playing it to the end changes its played
  // state; a new object lets the hero rebuild its menu for that state
  const unsub = api.subscribe(
    EventType.PLAYLOG_UPDATED,
    (evt: EventMessage) => {
      const update = evt.data as PlaylogUpdate | undefined;
      const episode = itemDetails.value;
      if (!update || !episode || update.uri !== episode.uri) return;
      // per-user playlog: ignore changes belonging to another user (null = everyone)
      if (update.userid && update.userid !== store.currentUser?.user_id) return;
      itemDetails.value = {
        ...episode,
        fully_played: update.fully_played,
        resume_position_ms: update.seconds_played * 1000,
      };
    },
  );
  onBeforeUnmount(unsub);
});

// stepping to another episode navigates in place, so it starts at the top
watch(() => itemDetails.value?.uri, startAtTop);

/**
 * Whether the podcast is the one the episode belongs to, also when it is the
 * library copy of the provider podcast the episode points at.
 */
function isPodcastOf(podcast: Podcast, episode: PodcastEpisode): boolean {
  const { item_id, provider } = episode.podcast;
  return (
    podcast.uri === episode.podcast.uri ||
    podcast.provider_mappings.some(
      (mapping) =>
        mapping.item_id === item_id &&
        [mapping.provider_instance, mapping.provider_domain].includes(provider),
    )
  );
}
</script>

<style scoped>
.transcript-body {
  max-height: 60vh;
  overflow-y: auto;
}

.transcript-status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 24px 0;
  opacity: 0.7;
}

.transcript-text {
  white-space: pre-wrap;
  overflow-wrap: break-word;
  font-size: 0.875rem;
  line-height: 1.625;
}
</style>
