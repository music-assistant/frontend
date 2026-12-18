<template>
  <SeasonalWrapScene
    :image="artwork[1] ?? artwork[0]"
    :icon="Clock"
    :eyebrow="title"
    backdrop="strong"
  >
    <div class="flex min-w-0 flex-col items-start">
      <p
        class="m-0 mb-1 text-xs leading-4 font-medium opacity-90 sm:text-[13px] sm:leading-[18px]"
      >
        {{ $t("statistics_wrap_listener_profile") }}
      </p>
      <h2
        class="m-0 line-clamp-2 max-w-full text-[34px] leading-[1.05] font-black tracking-[-0.75px] wrap-anywhere [text-shadow:0_1px_6px_rgb(0_0_0/0.35)] sm:text-[44px] sm:tracking-[-1px]"
      >
        {{ $t(`statistics_profile_${peakWindow.profile}`) }}
      </h2>
      <p
        class="m-0 mt-1.5 text-[15px] leading-[22px] text-white/85 sm:text-base sm:leading-6"
      >
        {{
          $t("statistics_window_share", {
            share: peakWindow.share,
            start: formatHour(peakWindow.startHour, locale),
            end: formatHour(peakWindow.endHour, locale),
          })
        }}
      </p>
    </div>
    <SeasonalWrapBarChart
      :columns="blockColumns"
      :label="blocksLabel"
      stub
      sparse-labels
      class="h-32 shrink-0 sm:h-36"
    />
    <SeasonalWrapBarChart
      :columns="weekdayColumns"
      :label="weekdaysLabel"
      class="h-[104px] shrink-0 sm:h-28"
    />
    <p
      class="m-0 text-[13px] leading-[18px] text-white/80 sm:text-sm sm:leading-5"
    >
      {{ busiestDayLabel }}
    </p>
    <dl class="m-0 flex gap-5">
      <div v-for="stat in stats" :key="stat.label">
        <dt class="text-xs leading-4 text-white/80">{{ stat.label }}</dt>
        <dd
          class="m-0 mt-0.5 text-lg leading-6 font-bold whitespace-nowrap tabular-nums sm:text-xl sm:leading-[26px]"
        >
          {{ stat.value }}
        </dd>
      </div>
    </dl>
  </SeasonalWrapScene>
</template>

<script setup lang="ts">
import SeasonalWrapBarChart from "@/components/statistics/wrap/SeasonalWrapBarChart.vue";
import SeasonalWrapScene from "@/components/statistics/wrap/SeasonalWrapScene.vue";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import {
  hourBlocks,
  hourlyTotals,
  LISTENING_WINDOW_HOURS,
  peakIndex,
  peakListeningWindow,
  weekdayTotals,
} from "@/helpers/statistics_activity";
import {
  formatCount,
  formatHour,
  formatShortHour,
  weekdayNames,
} from "@/helpers/statistics_format";
import { playsLabel } from "@/helpers/statistics_labels";
import { shareList } from "@/helpers/statistics_rankings";
import { formatBucketLabel } from "@/helpers/statistics_time_series";
import type { StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Clock } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  wrap: StatisticsSeasonalWrap;
  // the label above the slide, which also names it to a screen reader
  title: string;
}>();

const { artwork } = useSeasonalWrap();
const locale = useCanonicalLocale();

const hourly = computed(() => hourlyTotals(props.wrap.listening_activity));
// a wrap always has plays, so there is always a peak
const peakWindow = computed(() => peakListeningWindow(hourly.value)!);
const peakHour = computed(
  () => peakListeningWindow(hourly.value, 1)!.startHour,
);
const weekdays = computed(() => weekdayTotals(props.wrap.listening_activity));
const busiestWeekday = computed(() => peakIndex(weekdays.value));

const blocks = computed(() => hourBlocks(hourly.value));
const peakBlock = computed(() => peakIndex(blocks.value));

const blockColumns = computed(() =>
  blocks.value.map((value, block) => {
    const start = block * LISTENING_WINDOW_HOURS;
    return {
      start,
      label: formatShortHour(start, locale.value),
      value,
      highlighted: block === peakBlock.value,
    };
  }),
);
const weekdayColumns = computed(() => {
  const names = weekdayNames(locale.value);
  return weekdays.value.map((value, weekday) => ({
    label: names[weekday],
    value,
    highlighted: weekday === busiestWeekday.value,
  }));
});

const blocksLabel = computed(() =>
  $t("statistics_wrap_hours_accessible", {
    values: shareList(
      blockColumns.value.map((column) => ({
        name: formatHour(column.start, locale.value),
        value: column.value,
      })),
    ),
  }),
);
const weekdaysLabel = computed(() => {
  const names = weekdayNames(locale.value, "long");
  return $t("statistics_wrap_weekdays_accessible", {
    values: shareList(
      weekdays.value.map((value, weekday) => ({ name: names[weekday], value })),
    ),
  });
});

const busiestDayLabel = computed(() =>
  $t("statistics_wrap_busiest_day", {
    date: formatBucketLabel(props.wrap.busiest_day.timestamp, locale.value),
    plays: playsLabel(props.wrap.busiest_day.value, locale.value),
  }),
);
const stats = computed(() => {
  const streak = props.wrap.longest_streak;
  return [
    {
      label: $t("statistics_wrap_longest_streak"),
      value: $t("statistics_wrap_streak_days", streak, {
        named: { count: formatCount(streak, locale.value) },
      }),
    },
    {
      label: $t("statistics_wrap_busiest_weekday"),
      value: weekdayNames(locale.value, "long")[busiestWeekday.value],
    },
    {
      label: $t("statistics_peak_hour"),
      value: formatHour(peakHour.value, locale.value),
    },
  ];
});
</script>
