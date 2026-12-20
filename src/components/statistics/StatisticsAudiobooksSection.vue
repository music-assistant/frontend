<template>
  <section
    v-if="visible"
    class="flex flex-col gap-4"
    :aria-label="$t('statistics_audiobooks_podcasts')"
  >
    <h2 class="m-0 mt-2 text-xl font-bold">
      {{ $t("statistics_audiobooks_podcasts") }}
    </h2>
    <StatisticsCard
      prominent
      :title="$t('statistics_listening_time_over_time')"
      :subtitle="$t('statistics_listening_time_over_time_subtitle')"
      :error="failed.has('audiobookListeningOverTime')"
      :empty="totalSeconds === 0"
      :empty-text="$t('statistics_audiobooks_podcasts_empty')"
      min-height-class="min-h-[190px]"
      class="px-6 py-5"
    >
      <p class="m-0 text-[40px] leading-none font-extrabold tracking-[-1px]">
        {{ totalLabel }}
      </p>
      <StatisticsPlaysChart
        :data="chartData"
        :value-label="
          $t(inHours ? 'statistics_hours_label' : 'statistics_minutes_label')
        "
        :title="$t('statistics_listening_time_over_time')"
        :format-value="formatChartValue"
      />
    </StatisticsCard>
    <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
      <StatisticsTimeRankingCard
        :title="$t('statistics_top_audiobooks')"
        :empty-text="$t('statistics_audiobooks_empty')"
        :listening-time="data.audiobookListeningTime"
        :error="failed.has('audiobookListeningTime')"
      />
      <StatisticsTimeRankingCard
        :title="$t('statistics_top_podcasts')"
        :empty-text="$t('statistics_podcasts_empty')"
        :listening-time="data.podcastListeningTime"
        :error="failed.has('podcastListeningTime')"
      />
      <StatisticsTimeRankingCard
        :title="$t(PEOPLE_TITLES[people])"
        :empty-text="$t('statistics_people_empty')"
        :listening-time="data[PEOPLE_SECTIONS[people]]"
        :error="failed.has(PEOPLE_SECTIONS[people])"
      >
        <template #title-info>
          <StatisticsLibraryInfo
            :explanation="$t('statistics_library_based_people')"
          />
        </template>
        <template #header>
          <Tabs v-model="people" class="max-w-full min-w-0">
            <TabsList :aria-label="$t('statistics_people')">
              <!-- Vuetify's own .border colours the trigger's transparent border;
                   the state variant outranks it -->
              <TabsTrigger
                v-for="(_, value) in PEOPLE_SECTIONS"
                :key="value"
                :value="value"
                class="px-[12px] text-[13px] data-[state=inactive]:border-transparent"
              >
                {{ $t(PEOPLE_TABS[value]) }}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </template>
      </StatisticsTimeRankingCard>
    </div>
  </section>
</template>

<script setup lang="ts">
import StatisticsCard from "@/components/statistics/StatisticsCard.vue";
import StatisticsLibraryInfo from "@/components/statistics/StatisticsLibraryInfo.vue";
import StatisticsPlaysChart, {
  type PlaysChartDatum,
} from "@/components/statistics/StatisticsPlaysChart.vue";
import StatisticsTimeRankingCard from "@/components/statistics/StatisticsTimeRankingCard.vue";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import type {
  StatisticsData,
  StatisticsSection,
} from "@/composables/useStatistics";
import { formatListeningDuration } from "@/helpers/statistics_format";
import {
  formatBucketAxisLabel,
  formatBucketLabel,
} from "@/helpers/statistics_time_series";
import type { StatisticsPeriod } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, ref } from "vue";

const props = defineProps<{
  data: StatisticsData;
  failed: ReadonlySet<StatisticsSection>;
  period: StatisticsPeriod;
  loading?: boolean;
}>();

type People = "author" | "narrator";

const PEOPLE_SECTIONS = {
  author: "authorListeningTime",
  narrator: "narratorListeningTime",
} as const satisfies Record<People, StatisticsSection>;
const PEOPLE_TABS: Record<People, string> = {
  author: "statistics_authors",
  narrator: "statistics_narrators",
};
const PEOPLE_TITLES: Record<People, string> = {
  author: "statistics_top_authors",
  narrator: "statistics_top_narrators",
};
const SECTIONS: StatisticsSection[] = [
  "audiobookListeningOverTime",
  "audiobookListeningTime",
  "podcastListeningTime",
  ...Object.values(PEOPLE_SECTIONS),
];

const people = ref<People>("author");
const locale = useCanonicalLocale();

const totalSeconds = computed(() =>
  props.data.audiobookListeningOverTime.reduce(
    (total, point) => total + point.value,
    0,
  ),
);
// shown only to those who listened to audiobooks or podcasts in the period,
// for at least a minute
const visible = computed(
  () =>
    !props.loading &&
    (totalSeconds.value >= 60 ||
      SECTIONS.some((section) => props.failed.has(section))),
);
const totalLabel = computed(() =>
  formatListeningDuration(totalSeconds.value / 60, locale.value),
);
// the months of all time would run into thousands of minutes
const inHours = computed(() => props.period === "all_time");
// a week of days reads best as weekday names
const preferWeekday = computed(() => props.period === "week");
const chartData = computed<PlaysChartDatum[]>(() =>
  props.data.audiobookListeningOverTime.map((point) => ({
    // whole minutes, or hours to a tenth
    plays: inHours.value
      ? Math.round(point.value / 360) / 10
      : Math.round(point.value / 60),
    label: formatBucketLabel(point.timestamp, locale.value),
    axisLabel: formatBucketAxisLabel(
      point.timestamp,
      locale.value,
      preferWeekday.value,
    ),
  })),
);
const formatChartValue = (value: number) =>
  formatListeningDuration(inHours.value ? value * 60 : value, locale.value);
</script>
