<template>
  <SeasonalWrapScene :image="artwork[0]" :icon="Calendar" :eyebrow="title">
    <!-- on desktop the artwork and the counts share a row above the text. The
         artwork's row gives way first when the window is short -->
    <div
      class="grid min-h-0 flex-1 grid-rows-[minmax(0,264px)_auto_auto] content-end-safe gap-[26px] sm:grid-cols-[auto_minmax(0,1fr)] sm:grid-rows-[minmax(auto,296px)_auto] sm:content-center-safe sm:gap-x-10 sm:gap-y-[22px]"
    >
      <div
        class="relative aspect-square h-full overflow-hidden rounded-lg bg-muted text-muted-foreground shadow-[0_8px_24px_rgb(0_0_0/0.35)] sm:col-start-1 sm:row-start-1"
        aria-hidden="true"
      >
        <div
          v-if="artwork.length >= MOSAIC_TILES"
          class="grid size-full grid-cols-2"
        >
          <img
            v-for="url in artwork.slice(0, MOSAIC_TILES)"
            :key="url"
            :src="url"
            alt=""
            draggable="false"
            class="size-full object-cover"
          />
        </div>
        <img
          v-else-if="artwork.length"
          :src="artwork[0]"
          alt=""
          draggable="false"
          class="size-full object-cover"
        />
        <Disc3 v-else class="absolute inset-0 m-auto size-12" />
      </div>

      <div
        class="flex min-w-0 flex-col items-start sm:col-span-2 sm:row-start-2"
      >
        <p
          class="m-0 mb-1 text-xs leading-4 font-medium opacity-90 sm:text-[13px] sm:leading-[18px]"
        >
          {{ $t("statistics_wrap_headline_kind") }}
        </p>
        <h2
          class="m-0 max-w-full text-[48px] leading-[1.05] font-black tracking-[-1.5px] [text-shadow:0_1px_6px_rgb(0_0_0/0.35)] sm:text-[60px] sm:tracking-[-2px]"
          data-testid="seasonal-wrap-hours"
        >
          {{ hours || playsLabel(wrap.summary.total_plays, locale) }}
        </h2>
        <p
          class="m-0 mt-1.5 text-[15px] leading-[22px] text-white/85 sm:text-base sm:leading-6"
        >
          {{ daysLabel }}
        </p>
        <Badge
          v-if="comparison"
          variant="outline"
          class="mt-3 max-w-full gap-1.5 border-[1px] border-white/25 bg-black/40 px-2.5 py-[3px] leading-4 text-white"
        >
          <component
            :is="comparison.icon"
            v-if="comparison.icon"
            aria-hidden="true"
          />
          <span class="min-w-0 truncate">{{ comparison.label }}</span>
        </Badge>
      </div>

      <dl
        class="m-0 flex gap-7 sm:col-start-2 sm:row-start-1 sm:flex-col sm:self-end sm:gap-5"
      >
        <div v-for="stat in stats" :key="stat.label">
          <dt class="text-xs leading-4 text-white/80">{{ stat.label }}</dt>
          <dd
            class="m-0 mt-0.5 text-[22px] leading-7 font-bold whitespace-nowrap tabular-nums sm:text-[32px] sm:leading-[38px]"
          >
            {{ stat.value }}
          </dd>
        </div>
      </dl>
    </div>
  </SeasonalWrapScene>
</template>

<script setup lang="ts">
import SeasonalWrapScene from "@/components/statistics/wrap/SeasonalWrapScene.vue";
import { Badge } from "@/components/ui/badge";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { formatCount } from "@/helpers/statistics_format";
import { playsLabel } from "@/helpers/statistics_labels";
import {
  listeningChange,
  wrapDays,
  wrapMonths,
} from "@/helpers/statistics_wrap";
import type { StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Calendar, Disc3, TrendingDown, TrendingUp } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  wrap: StatisticsSeasonalWrap;
  // the label above the slide, which also names it to a screen reader
  title: string;
}>();

const MOSAIC_TILES = 4;

const { hours, artwork } = useSeasonalWrap();
const locale = useCanonicalLocale();

const daysLabel = computed(() =>
  $t("statistics_wrap_days_listened", {
    count: formatCount(props.wrap.days_listened, locale.value),
    days: formatCount(wrapDays(props.wrap.summary), locale.value),
  }),
);
const stats = computed(() => {
  const { total_plays, unique_tracks, unique_artists } = props.wrap.summary;
  return [
    // without hours the plays are the headline
    ...(hours.value
      ? [{ label: $t("statistics_plays_label"), value: total_plays }]
      : []),
    { label: $t("tracks"), value: unique_tracks },
    { label: $t("artists"), value: unique_artists },
  ].map((stat) => ({ ...stat, value: formatCount(stat.value, locale.value) }));
});
// listening time against the three months before, when the history covers them
const comparison = computed(() => {
  const previous = props.wrap.previous_summary;
  if (!previous) return undefined;
  const change = listeningChange(props.wrap.summary, previous);
  if (change === undefined) return undefined;
  const months = $t("statistics_wrap_months", {
    ...wrapMonths(previous, locale.value),
  });
  if (change === 0) {
    return { label: $t("statistics_wrap_same_as", { months }) };
  }
  const percent = formatCount(Math.abs(change), locale.value);
  return change > 0
    ? {
        icon: TrendingUp,
        label: $t("statistics_wrap_more_than", { percent, months }),
      }
    : {
        icon: TrendingDown,
        label: $t("statistics_wrap_less_than", { percent, months }),
      };
});
</script>
