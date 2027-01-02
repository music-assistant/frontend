<template>
  <SeasonalWrapScene
    :image="wrapArtworkUrl(top.item)"
    :icon="Music"
    :eyebrow="title"
  >
    <!-- on desktop the cover sits beside the name; it gives way first when the window is short.
         On a phone it keeps room for its badge and play button, and a short screen scrolls instead -->
    <div
      class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(96px,232px)_auto_auto] content-end-safe gap-y-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:grid-rows-[minmax(auto,216px)_auto] sm:content-center-safe sm:gap-x-6 sm:gap-y-[22px]"
    >
      <SeasonalWrapArtwork
        :item="top.item"
        class="aspect-square h-full shadow-[0_8px_24px_rgb(0_0_0/0.35)]"
      >
        <span
          class="absolute top-2.5 left-2.5 flex h-7 min-w-7 items-center justify-center rounded-full bg-background px-1.5 text-[13px] font-bold text-foreground"
          aria-hidden="true"
        >
          1
        </span>
        <Button
          size="icon"
          class="absolute right-2.5 bottom-2.5 size-10 rounded-full shadow-md focus-visible:ring-white/80 max-sm:size-12"
          :aria-label="$t('statistics_play_item', { name: top.item.name })"
          :disabled="!itemIsAvailable(top.item)"
          :aria-busy="isStarting(top.item.uri) || undefined"
          @click="play"
        >
          <Spinner v-if="isStarting(top.item.uri)" class="size-5" />
          <Play
            v-else
            class="play-icon-centered size-[18px] fill-current"
            aria-hidden="true"
          />
        </Button>
      </SeasonalWrapArtwork>
      <div class="flex min-w-0 flex-col items-start sm:self-end">
        <p
          class="m-0 mb-1 text-xs leading-4 font-medium opacity-90 sm:text-[13px] sm:leading-[18px]"
        >
          {{ $t("statistics_wrap_top_track_kind") }}
        </p>
        <h2
          class="m-0 line-clamp-2 max-w-full text-[34px] leading-[1.05] font-black tracking-[-0.75px] wrap-anywhere [text-shadow:0_1px_6px_rgb(0_0_0/0.35)] sm:text-[40px] sm:tracking-[-1px]"
        >
          {{ top.item.name }}
        </h2>
        <!-- the artists give way to the play count -->
        <p
          class="m-0 mt-1.5 flex max-w-full gap-1 text-[15px] leading-[22px] text-white/85 sm:text-base sm:leading-6"
        >
          <template v-if="topArtists">
            <span class="truncate">{{ topArtists }}</span>
            <span aria-hidden="true">·</span>
          </template>
          <span class="shrink-0">{{ playsLabel(top.play_count, locale) }}</span>
        </p>
      </div>
      <SeasonalWrapRankedList
        :ranking="wrap.top_tracks"
        class="mt-2.5 sm:col-span-2 sm:mt-0"
      >
        <template #subtitle="{ entry }">{{ artistNames(entry) }}</template>
      </SeasonalWrapRankedList>
    </div>
  </SeasonalWrapScene>
</template>

<script setup lang="ts">
import SeasonalWrapArtwork from "@/components/statistics/wrap/SeasonalWrapArtwork.vue";
import SeasonalWrapRankedList from "@/components/statistics/wrap/SeasonalWrapRankedList.vue";
import SeasonalWrapScene from "@/components/statistics/wrap/SeasonalWrapScene.vue";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { wrapArtworkUrl } from "@/composables/useSeasonalWrap";
import { useStartingItems } from "@/composables/useStartingItems";
import { handlePlayBtnClick } from "@/helpers/media_item_actions";
import { playsLabel } from "@/helpers/statistics_labels";
import { getArtistsString } from "@/helpers/utils";
import { itemIsAvailable } from "@/plugins/api/helpers";
import type {
  StatisticsSeasonalWrap,
  StatisticsTopItemResult,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Music, Play } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  wrap: StatisticsSeasonalWrap;
  // the label above the slide, which also names it to a screen reader
  title: string;
}>();

const locale = useCanonicalLocale();
const { isStarting } = useStartingItems();
const top = computed(() => props.wrap.top_tracks[0]);

const artistNames = (entry: StatisticsTopItemResult) =>
  getArtistsString(entry.artists ?? []);
const topArtists = computed(() => artistNames(top.value));

function play(event: MouseEvent): void {
  handlePlayBtnClick(top.value.item, event.clientX, event.clientY);
}
</script>
