<template>
  <section v-if="visible" class="flex flex-col gap-4" :aria-label="heading">
    <h2 class="m-0 mt-2 text-lg font-bold">
      {{ heading }}
    </h2>
    <StatisticsCard
      v-if="hasContent('audiobookPodcastListeningOverTime')"
      prominent
      :title="$t('statistics_listening_time_over_time')"
      :loading="loading"
      :error="failed.has('audiobookPodcastListeningOverTime')"
      min-height-class="min-h-[190px]"
      class="px-6 py-5"
    >
      <p class="m-0 text-[40px] leading-none font-extrabold tracking-[-1px]">
        {{ totalLabel }}
      </p>
      <StatisticsPlaysChart
        :data="chartData"
        :value-label="$t('statistics_minutes_label')"
        :title="$t('statistics_listening_time_over_time')"
        :format-value="formatChartValue"
      />
    </StatisticsCard>
    <div class="flex flex-wrap gap-4">
      <StatisticsTimeRankingCard
        v-if="hasContent('audiobookListeningTime')"
        class="flex-[1_1_300px]"
        :title="$t('statistics_top_audiobooks')"
        :loading="loading"
        :listening-time="data.audiobookListeningTime"
        :error="failed.has('audiobookListeningTime')"
      />
      <StatisticsTimeRankingCard
        v-if="hasContent('podcastListeningTime')"
        class="flex-[1_1_300px]"
        :title="$t('statistics_top_podcasts')"
        :loading="loading"
        :listening-time="data.podcastListeningTime"
        :error="failed.has('podcastListeningTime')"
      />
      <StatisticsTimeRankingCard
        v-if="shownPeople && hasPeople"
        class="flex-[1_1_300px]"
        :title="$t(shownPeople.title)"
        :empty-text="$t('statistics_people_empty')"
        :listening-time="data[shownPeople.section]"
        :loading="loading"
        :error="failed.has(shownPeople.section)"
      >
        <template #title-info>
          <StatisticsLibraryInfo
            :explanation="$t('statistics_library_based_people')"
          />
        </template>
        <template v-if="people.length > 1" #header>
          <Tabs v-model="selectedType" class="max-w-full min-w-0">
            <TabsList :aria-label="$t('statistics_people')">
              <!-- Vuetify's own .border colours the trigger's transparent border;
                   the state variant outranks it -->
              <TabsTrigger
                v-for="{ type, tab } in people"
                :key="type"
                :value="type"
                class="px-[12px] text-[13px] data-[state=inactive]:border-transparent"
              >
                {{ $t(tab) }}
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
import { formatTotalDuration } from "@/helpers/duration";
import {
  formatBucketAxisLabel,
  formatBucketLabel,
} from "@/helpers/statistics_time_series";
import api from "@/plugins/api";
import { ArtistType, type StatisticsPeriod } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, onMounted, ref } from "vue";

const props = defineProps<{
  data: StatisticsData;
  failed: ReadonlySet<StatisticsSection>;
  period: StatisticsPeriod;
  loading?: boolean;
}>();

const PEOPLE = [
  {
    type: ArtistType.AUTHOR,
    section: "authorListeningTime",
    title: "statistics_top_authors",
    tab: "authors",
  },
  {
    type: ArtistType.NARRATOR,
    section: "narratorListeningTime",
    title: "statistics_top_narrators",
    tab: "narrators",
  },
] as const;

const libraryArtistTypes = ref<ArtistType[]>([]);
const selectedType = ref<ArtistType>(ArtistType.AUTHOR);
// a library can hold authors without narrators, or neither
const people = computed(() =>
  PEOPLE.filter(({ type }) => libraryArtistTypes.value.includes(type)),
);
const shownPeople = computed(
  () =>
    people.value.find(({ type }) => type === selectedType.value) ??
    people.value.at(0),
);
onMounted(async () => {
  libraryArtistTypes.value = await api.getLibraryArtistTypes();
});

const sections = computed<StatisticsSection[]>(() => [
  "audiobookPodcastListeningOverTime",
  "audiobookListeningTime",
  "podcastListeningTime",
  ...people.value.map(({ section }) => section),
]);
const locale = useCanonicalLocale();

const totalSeconds = computed(() =>
  props.data.audiobookPodcastListeningOverTime.reduce(
    (total, point) => total + point.value,
    0,
  ),
);
// shown only to those who listened to audiobooks or podcasts in the period,
// for at least a minute; the previous period's data keeps it in place while
// a new one loads
const visible = computed(
  () =>
    totalSeconds.value >= 60 ||
    sections.value.some((section) => props.failed.has(section)),
);
// most listeners only use some of the cards
const hasContent = (section: StatisticsSection) =>
  props.failed.has(section) || props.data[section].length > 0;
const hasPeople = computed(() =>
  people.value.some(({ section }) => hasContent(section)),
);
// names only the media types that have a card
const heading = computed(() => {
  const hasAudiobooks = hasContent("audiobookListeningTime") || hasPeople.value;
  const hasPodcasts = hasContent("podcastListeningTime");
  if (hasAudiobooks === hasPodcasts) {
    return $t("statistics_audiobooks_podcasts");
  }
  return $t(hasAudiobooks ? "audiobooks" : "podcasts");
});
const totalLabel = computed(() => formatTotalDuration(totalSeconds.value));
// a week of days reads best as weekday names
const preferWeekday = computed(() => props.period === "week");
const chartData = computed<PlaysChartDatum[]>(() =>
  props.data.audiobookPodcastListeningOverTime.map((point) => ({
    plays: Math.round(point.value / 60),
    label: formatBucketLabel(point.timestamp, locale.value),
    axisLabel: formatBucketAxisLabel(
      point.timestamp,
      locale.value,
      preferWeekday.value,
    ),
  })),
);
const formatChartValue = (minutes: number) => formatTotalDuration(minutes * 60);
</script>
