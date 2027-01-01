<template>
  <!-- laid out as the rows of the other detail pages -->
  <section v-if="titleKey" class="px-[28px] pt-[26px] max-[769px]:px-[16px]">
    <div class="mb-2 flex flex-wrap items-center justify-between gap-2.5">
      <DetailSectionTitle :title="$t(titleKey)" />
      <!-- a single tab says no more than the title -->
      <Tabs
        v-if="tabs.length > 1"
        :model-value="shownTab"
        @update:model-value="(v) => (activeTab = v as ChapterTab)"
      >
        <TabsList>
          <!-- only the picked tab is raised, the others stay plain text -->
          <TabsTrigger
            v-for="tab in tabs"
            :key="tab.id"
            :value="tab.id"
            class="data-[state=inactive]:border-transparent data-[state=inactive]:bg-transparent data-[state=inactive]:shadow-none"
          >
            {{ $t(tab.labelKey) }}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
    <!-- the hover area reaches past the text, so the rows line up with the title;
         the dividers span the text only -->
    <ItemGroup
      class="-mx-2 gap-0 [&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:inset-x-2 [&>*+*]:before:top-0 [&>*+*]:before:h-px [&>*+*]:before:bg-foreground/[0.08]"
    >
      <template v-for="row in rows" :key="row.key">
        <Item
          v-if="row.chapter"
          as="button"
          type="button"
          class="group h-14 w-full flex-nowrap gap-3 rounded-lg border-0 p-0 px-2 text-left hover:bg-foreground/[0.05] disabled:opacity-50"
          :disabled="!playable"
          :aria-current="isPlaying(row.chapter) ? 'true' : undefined"
          data-testid="chapter-row"
          @click="chapterClicked(row.chapter)"
        >
          <ItemMedia
            class="size-10 gap-0 rounded-md bg-foreground/[0.08] text-[13px] font-medium tabular-nums"
            :class="{ 'bg-primary/12 text-primary': isPlaying(row.chapter) }"
          >
            <Play
              v-if="playable"
              :size="16"
              class="hidden fill-current group-hover:block group-focus-visible:block"
              aria-hidden="true"
            />
            <span
              :class="{
                'group-hover:hidden group-focus-visible:hidden': playable,
              }"
            >
              <!-- a block, as an inline icon sits on the text baseline, above the centre -->
              <AudioLines
                v-if="isPlaying(row.chapter)"
                :size="18"
                class="block"
                aria-hidden="true"
                data-testid="chapter-playing"
              />
              <template v-else>{{ row.chapter.position }}</template>
            </span>
          </ItemMedia>
          <ItemContent class="min-w-0 gap-0">
            <ItemTitle
              class="block w-full truncate text-[15px] leading-5"
              :class="{ 'text-primary': isPlaying(row.chapter) }"
              data-testid="chapter-name"
            >
              {{ row.chapter.name }}
            </ItemTitle>
          </ItemContent>
          <ItemActions
            class="min-w-11 shrink-0 justify-end text-right text-[13px] text-muted-foreground tabular-nums"
            data-testid="chapter-start"
          >
            {{ formatDuration(row.chapter.start) }}
          </ItemActions>
          <span class="w-7 shrink-0"></span>
        </Item>
        <BookmarkRow
          v-else-if="row.bookmark"
          :bookmark="row.bookmark"
          :editable="isEditable(row.bookmark)"
          :disabled="!bookmarkPlayable(row.bookmark)"
          @play="bookmarkClicked(row.bookmark)"
          @rename="renameClicked(row.bookmark)"
          @remove="removeClicked(row.bookmark)"
        />
      </template>
    </ItemGroup>
    <BookmarkDialog
      v-model:open="renameDialogOpen"
      :title="$t('rename_bookmark')"
      :initial-name="renamedBookmark?.name ?? ''"
      :stored-in="renamedBookmark ? storeName(renamedBookmark) : ''"
      @save="renameSaved"
    />
  </section>
</template>

<script setup lang="ts">
import BookmarkDialog from "@/components/BookmarkDialog.vue";
import BookmarkRow from "@/components/BookmarkRow.vue";
import DetailSectionTitle from "@/components/details/DetailSectionTitle.vue";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBookmarkActions, useBookmarks } from "@/composables/useBookmarks";
import { usePlayingChapter } from "@/composables/usePlayingChapter";
import {
  chaptersFitBookmarks,
  groupBookmarksByChapter,
} from "@/helpers/chapters";
import { AudioLines, Play } from "@lucide/vue";
import { playMedia } from "@/helpers/play_media";
import { formatDuration } from "@/helpers/utils";
import { itemIsAvailable } from "@/plugins/api/helpers";
import {
  MediaType,
  type Audiobook,
  type MediaItemBookmark,
  type MediaItemChapter,
  type PodcastEpisode,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, ref } from "vue";

export interface Props {
  itemDetails: Audiobook | PodcastEpisode;
}
const props = defineProps<Props>();

const { bookmarks } = useBookmarks(() => {
  const item = props.itemDetails;
  return {
    mediaType: item.media_type,
    itemId: item.item_id,
    provider: item.provider,
    uri: item.uri,
    // a change made to any copy of the item
    copyUris: [
      item.uri,
      ...item.provider_mappings.map(
        (x) => `${x.provider_instance}://${item.media_type}/${x.item_id}`,
      ),
    ],
  };
});

type ChapterTab = "chapters" | "bookmarks" | "all";

// the combined tab first when the item has both kinds, then a tab per kind
const tabs = computed(() => {
  const hasChapters = !!props.itemDetails.metadata?.chapters?.length;
  const hasBookmarks = bookmarks.value.length > 0;
  const result: { id: ChapterTab; labelKey: string }[] = [];
  // the bookmarks of a copy with chapters of its own do not fit the item's ones
  if (hasChapters && hasBookmarks && chaptersFitBookmarks(props.itemDetails)) {
    result.push({ id: "all", labelKey: "chapters_and_bookmarks_tab" });
  }
  if (hasChapters) result.push({ id: "chapters", labelKey: "chapters" });
  if (hasBookmarks) result.push({ id: "bookmarks", labelKey: "bookmarks" });
  return result;
});

// a single kind names the list after itself, both kinds after the two of them
const titleKey = computed(() =>
  tabs.value.length > 1 ? "chapters_and_bookmarks" : tabs.value[0]?.labelKey,
);

const activeTab = ref<ChapterTab>("all");

const {
  renameDialogOpen,
  renamedBookmark,
  isEditable,
  storeName,
  renameClicked,
  renameSaved,
  removeClicked,
} = useBookmarkActions(() => props.itemDetails.media_type);

// the picked tab while the item has it, the first one otherwise
const shownTab = computed(() =>
  tabs.value.some((x) => x.id === activeTab.value)
    ? activeTab.value
    : tabs.value[0]?.id,
);

interface ChapterRow {
  key: string;
  chapter?: MediaItemChapter;
  bookmark?: MediaItemBookmark;
}

const bookmarkKey = (bookmark: MediaItemBookmark) =>
  `${bookmark.provider_instance}-${bookmark.item_id}-${bookmark.start}`;

const rows = computed<ChapterRow[]>(() => {
  const tab = shownTab.value;
  if (tab === "chapters") {
    // in playing order, as the timeline and the grouped tab show them
    return [...(props.itemDetails.metadata?.chapters ?? [])]
      .sort((a, b) => a.start - b.start)
      .map((chapter) => ({
        key: `chapter-${chapter.position}`,
        chapter,
      }));
  }
  if (tab === "bookmarks") {
    return [...bookmarks.value]
      .sort((a, b) => a.start - b.start)
      .map((bookmark) => ({ key: bookmarkKey(bookmark), bookmark }));
  }
  // each chapter is followed by the bookmarks inside it
  return groupBookmarksByChapter(
    props.itemDetails.metadata?.chapters,
    bookmarks.value,
  ).flatMap((group) => [
    ...(group.chapter
      ? [{ key: `chapter-${group.chapter.position}`, chapter: group.chapter }]
      : []),
    ...group.bookmarks.map((bookmark) => ({
      key: bookmarkKey(bookmark),
      bookmark,
    })),
  ]);
});

const playable = computed(() => itemIsAvailable(props.itemDetails));

const playingPosition = usePlayingChapter(() => props.itemDetails);
const isPlaying = (chapter: MediaItemChapter) =>
  chapter.position === playingPosition.value;

const chapterClicked = function (chapter: MediaItemChapter) {
  if (!playable.value) return;
  // an episode is played on its own, so it starts at a position, not a chapter
  playMedia(
    props.itemDetails.uri,
    undefined,
    props.itemDetails.media_type === MediaType.PODCAST_EPISODE
      ? { start_position: chapter.start }
      : { start_item: chapter.position.toString() },
  );
};

// a bookmark plays its own copy, so that copy has to be available
const bookmarkPlayable = (bookmark: MediaItemBookmark) =>
  itemIsAvailable(props.itemDetails) &&
  props.itemDetails.provider_mappings.some(
    (x) =>
      x.provider_instance === bookmark.provider_instance &&
      x.item_id === bookmark.item_id &&
      x.available,
  );

const bookmarkClicked = function (bookmark: MediaItemBookmark) {
  if (!bookmarkPlayable(bookmark)) return;
  // play the copy the bookmark was made on, its position may not fit another one
  playMedia(
    `${bookmark.provider_instance}://${props.itemDetails.media_type}/${bookmark.item_id}`,
    undefined,
    { start_position: bookmark.start },
  );
};
</script>
