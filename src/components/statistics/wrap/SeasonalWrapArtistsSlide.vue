<template>
  <SeasonalWrapScene
    :image="wrapArtworkUrl(top.item)"
    :icon="MicVocal"
    :eyebrow="title"
  >
    <!-- on desktop the picture sits beside the name; it gives way first when the window is short -->
    <div
      class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,232px)_auto_auto] content-end-safe gap-y-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:grid-rows-[minmax(auto,216px)_auto] sm:content-center-safe sm:gap-x-6 sm:gap-y-[22px]"
    >
      <SeasonalWrapArtwork
        :item="top.item"
        class="aspect-square h-full shadow-[0_8px_24px_rgb(0_0_0/0.35)]"
      />
      <div class="flex min-w-0 flex-col items-start sm:self-end">
        <p
          class="m-0 mb-1 text-xs leading-4 font-medium opacity-90 sm:text-[13px] sm:leading-[18px]"
        >
          {{ $t("statistics_top_artist") }}
        </p>
        <h2
          class="m-0 line-clamp-2 max-w-full text-[34px] leading-[1.05] font-black tracking-[-0.75px] wrap-anywhere [text-shadow:0_1px_6px_rgb(0_0_0/0.35)] sm:text-[40px] sm:tracking-[-1px]"
        >
          {{ top.item.name }}
        </h2>
        <p
          class="m-0 mt-1.5 text-[15px] leading-[22px] text-white/85 tabular-nums sm:text-base sm:leading-6"
        >
          {{ topLine }}
        </p>
      </div>
      <SeasonalWrapRankedList
        :ranking="wrap.top_artists"
        class="mt-2.5 sm:col-span-2 sm:mt-0"
      >
        <template #subtitle="{ entry }">
          <template v-if="entry.listening_seconds != null">
            {{ minutesLabel(entry.listening_seconds, locale) }}
          </template>
        </template>
      </SeasonalWrapRankedList>
    </div>
  </SeasonalWrapScene>
</template>

<script setup lang="ts">
import SeasonalWrapArtwork from "@/components/statistics/wrap/SeasonalWrapArtwork.vue";
import SeasonalWrapRankedList from "@/components/statistics/wrap/SeasonalWrapRankedList.vue";
import SeasonalWrapScene from "@/components/statistics/wrap/SeasonalWrapScene.vue";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { wrapArtworkUrl } from "@/composables/useSeasonalWrap";
import { minutesLabel, playsLabel } from "@/helpers/statistics_labels";
import type { StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { MicVocal } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  wrap: StatisticsSeasonalWrap;
  // the label above the slide, which also names it to a screen reader
  title: string;
}>();

const locale = useCanonicalLocale();
const top = computed(() => props.wrap.top_artists[0]);
const topLine = computed(() => {
  const plays = playsLabel(top.value.play_count, locale.value);
  if (top.value.listening_seconds == null) return plays;
  return `${plays} · ${minutesLabel(top.value.listening_seconds, locale.value)}`;
});
</script>
