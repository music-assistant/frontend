<template>
  <SeasonalWrapScene
    :image="artwork[2] ?? artwork[0]"
    :icon="Headphones"
    :eyebrow="title"
    backdrop="strong"
  >
    <div v-if="segments.length" class="flex min-w-0 flex-col items-start">
      <p
        class="m-0 mb-1 text-xs leading-4 font-medium opacity-90 sm:text-[13px] sm:leading-[18px]"
      >
        {{ $t("statistics_top_genre") }}
      </p>
      <h2 :class="HERO_CLASS">
        {{ segments[0].name }}
      </h2>
      <p
        class="m-0 mt-1.5 text-[15px] leading-[22px] text-white/85 sm:text-base sm:leading-6"
      >
        {{ $t("statistics_wrap_genre_share", { share: segments[0].share }) }}
      </p>
    </div>

    <div v-if="segments.length" class="flex flex-col gap-5 sm:gap-4">
      <div
        class="flex h-2.5 gap-0.5 overflow-hidden rounded-full sm:h-3"
        role="img"
        :aria-label="genresLabel"
      >
        <span
          v-for="(segment, index) in segments"
          :key="segmentKey(segment)"
          :class="segmentClass(segment, index)"
          :style="{ flex: `${segment.value} 1 0` }"
        ></span>
      </div>
      <ul
        class="m-0 grid list-none grid-cols-2 gap-x-5 gap-y-2.5 p-0 text-[13px] leading-4 sm:gap-x-8 sm:leading-[18px]"
        aria-hidden="true"
      >
        <li
          v-for="(segment, index) in segments"
          :key="segmentKey(segment)"
          class="flex min-w-0 items-center gap-2"
        >
          <span
            class="size-2 shrink-0 rounded-full"
            :class="segmentClass(segment, index)"
          ></span>
          <span class="min-w-0 flex-1 truncate">{{
            segmentName(segment, $t("statistics_genre_other"))
          }}</span>
          <span class="text-white/80 tabular-nums">{{ segment.share }}%</span>
        </li>
      </ul>
    </div>

    <div v-if="topDecade" class="flex flex-col">
      <p
        class="m-0 mb-1 text-xs leading-4 font-medium opacity-90 sm:text-[13px] sm:leading-[18px]"
      >
        {{ $t("statistics_release_years") }}
      </p>
      <!-- the slide's heading when there are no genres to lead it -->
      <component
        :is="segments.length ? 'p' : 'h2'"
        :class="
          segments.length
            ? 'm-0 text-xl leading-[26px] font-bold sm:text-2xl sm:leading-[30px]'
            : HERO_CLASS
        "
      >
        {{ $t("statistics_mostly_decade", { decade: topDecade.name }) }}
      </component>
      <SeasonalWrapBarChart
        :columns="decadeColumns"
        :label="decadesLabel"
        tinted
        stub
        class="mt-2.5 h-28 shrink-0 sm:h-[136px]"
      />
    </div>

    <Badge
      v-if="newArtists"
      variant="outline"
      class="max-w-full gap-1.5 border-[1px] border-white/25 bg-black/40 py-[3px] pr-2.5 pl-1 leading-4 text-white"
    >
      <SeasonalWrapArtwork
        :item="newArtists.top.item"
        class="size-5 shadow-[0_0_0_1.5px_rgb(0_0_0/0.6)]"
      />
      <span class="min-w-0 truncate">{{ newArtists.label }}</span>
    </Badge>
  </SeasonalWrapScene>
</template>

<script setup lang="ts">
import SeasonalWrapArtwork from "@/components/statistics/wrap/SeasonalWrapArtwork.vue";
import SeasonalWrapBarChart, {
  WRAP_HIGHLIGHT_CLASS,
} from "@/components/statistics/wrap/SeasonalWrapBarChart.vue";
import SeasonalWrapScene from "@/components/statistics/wrap/SeasonalWrapScene.vue";
import { Badge } from "@/components/ui/badge";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { formatCount } from "@/helpers/statistics_format";
import {
  segmentKey,
  segmentName,
  shareList,
  shareSegments,
  sortDecades,
  topEntry,
  type ShareSegment,
} from "@/helpers/statistics_rankings";
import type { StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Headphones } from "@lucide/vue";
import { computed } from "vue";

// listed only for a wrap with at least one genre or release year
const props = defineProps<{
  wrap: StatisticsSeasonalWrap;
  // the label above the slide, which also names it to a screen reader
  title: string;
}>();

// named genres from strongest to faintest, the rest grey; all at 3:1 over a white cover
const SEGMENT_CLASSES = [
  WRAP_HIGHLIGHT_CLASS,
  "bg-[color-mix(in_oklab,var(--primary)_70%,rgb(255_255_255/0.7))]",
  "bg-[color-mix(in_oklab,var(--primary)_45%,rgb(255_255_255/0.7))]",
  "bg-[color-mix(in_oklab,var(--primary)_25%,rgb(255_255_255/0.7))]",
];
const OTHER_SEGMENT_CLASS = "bg-white/55";
const HERO_CLASS =
  "m-0 line-clamp-2 max-w-full text-[34px] leading-[1.05] font-black tracking-[-0.75px] wrap-anywhere [text-shadow:0_1px_6px_rgb(0_0_0/0.35)] sm:text-[44px] sm:tracking-[-1px]";

const { artwork } = useSeasonalWrap();
const locale = useCanonicalLocale();

const segments = computed(() => shareSegments(props.wrap.genres));
const topDecade = computed(() => topEntry(props.wrap.decades));

const segmentClass = (segment: ShareSegment, index: number): string =>
  segment.isOther
    ? OTHER_SEGMENT_CLASS
    : SEGMENT_CLASSES[index % SEGMENT_CLASSES.length];
const genresLabel = computed(() =>
  $t("statistics_genres_accessible", {
    values: shareList(
      segments.value.map((segment) => ({
        name: segmentName(segment, $t("statistics_genre_other")),
        value: segment.value,
      })),
    ),
  }),
);

const decadeColumns = computed(() =>
  sortDecades(props.wrap.decades).map((decade) => ({
    label: decade.name,
    value: decade.value,
    highlighted: decade.name === topDecade.value?.name,
  })),
);
const decadesLabel = computed(() =>
  $t("statistics_decades_accessible", {
    values: shareList(sortDecades(props.wrap.decades)),
  }),
);

// only when the history covers the months before and an artist is new
const newArtists = computed(() => {
  const count = props.wrap.new_artists ?? 0;
  const top = props.wrap.top_new_artist;
  if (count <= 0 || !top) return undefined;
  return {
    top,
    label: $t("statistics_wrap_new_artists", count, {
      named: { count: formatCount(count, locale.value), name: top.item.name },
    }),
  };
});
</script>
