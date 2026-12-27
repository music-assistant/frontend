<template>
  <section v-if="visible" class="flex flex-col gap-4" :aria-label="heading">
    <h2 class="m-0 mt-2 text-lg font-bold">
      {{ heading }}
    </h2>
    <StatisticsCard
      v-if="showListeningTime"
      prominent
      :title="$t('statistics_listening_time_over_time')"
      :loading="loading"
      :error="failed.has('audiobookPodcastListeningOverTime')"
      min-height-class="min-h-[244px]"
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
    <StatisticsCard
      v-if="hasContent('finishedAudiobooks')"
      prominent
      :title="$t('statistics_finished_audiobooks')"
      :loading="loading"
      :error="failed.has('finishedAudiobooks')"
      min-height-class="min-h-[284px]"
      class="px-6 py-5"
    >
      <!-- counts books, not plays: replaying the end of a book finishes it again -->
      <p
        class="m-0 text-[40px] leading-none font-extrabold tracking-[-1px]"
        data-testid="finished-count"
      >
        {{ finishedCountLabel }}
      </p>
      <ul
        class="ma-scroll m-0 flex list-none gap-2 overflow-x-auto overscroll-x-contain p-0 pb-1"
        :aria-label="$t('statistics_finished_audiobooks')"
      >
        <li v-for="{ item } in shownFinishedAudiobooks" :key="item.uri">
          <EditorialMediaCard
            :item="item"
            :is-available="itemIsAvailable(item)"
            :disabled="!connected"
            :disable-play-button="playActionInProgress"
          />
        </li>
      </ul>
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
        v-if="shownPeople"
        class="flex-[1_1_300px]"
        :title="$t(shownPeople.title)"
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
import EditorialMediaCard from "@/components/discover/EditorialMediaCard.vue";
import StatisticsCard from "@/components/statistics/StatisticsCard.vue";
import StatisticsLibraryInfo from "@/components/statistics/StatisticsLibraryInfo.vue";
import StatisticsPlaysChart, {
  type PlaysChartDatum,
} from "@/components/statistics/StatisticsPlaysChart.vue";
import StatisticsTimeRankingCard from "@/components/statistics/StatisticsTimeRankingCard.vue";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { useMediaPlayState } from "@/composables/useMediaPlayState";
import {
  FINISHED_AUDIOBOOKS_LIMIT,
  type StatisticsData,
  type StatisticsSection,
} from "@/composables/useStatistics";
import { formatTotalDuration } from "@/helpers/duration";
import { formatCount } from "@/helpers/statistics_format";
import {
  formatBucketAxisLabel,
  formatBucketLabel,
} from "@/helpers/statistics_time_series";
import api from "@/plugins/api";
import { itemIsAvailable } from "@/plugins/api/helpers";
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

/** The number counts the finished books, the covers stop here. */
const FINISHED_COVERS_LIMIT = 20;

const libraryArtistTypes = ref<ArtistType[]>([]);
const selectedType = ref<ArtistType>(ArtistType.AUTHOR);
// most listeners only use some of the cards
const hasContent = (section: StatisticsSection) =>
  props.failed.has(section) || props.data[section].length > 0;
// a library can hold authors without narrators, or neither
const people = computed(() =>
  PEOPLE.filter(
    ({ type, section }) =>
      libraryArtistTypes.value.includes(type) && hasContent(section),
  ),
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
  "finishedAudiobooks",
  "audiobookListeningTime",
  "podcastListeningTime",
  ...people.value.map(({ section }) => section),
]);
const locale = useCanonicalLocale();
const { connected, playActionInProgress } = useMediaPlayState();
const shownFinishedAudiobooks = computed(() =>
  props.data.finishedAudiobooks.slice(0, FINISHED_COVERS_LIMIT),
);
const finishedCountLabel = computed(() => {
  const count = props.data.finishedAudiobooks.length;
  const label = formatCount(count, locale.value);
  // the server lists no more, so there can be others
  return count >= FINISHED_AUDIOBOOKS_LIMIT ? `${label}+` : label;
});

const totalSeconds = computed(() =>
  props.data.audiobookPodcastListeningOverTime.reduce(
    (total, point) => total + point.value,
    0,
  ),
);
// the server also lists the days without any listening
const showListeningTime = computed(
  () =>
    totalSeconds.value >= 60 ||
    props.failed.has("audiobookPodcastListeningOverTime"),
);
// shown only to those who listened to audiobooks or podcasts in the period,
// for at least a minute, or finished a book, which can happen in another app;
// the previous period's data keeps it in place while a new one loads
const visible = computed(
  () =>
    showListeningTime.value ||
    props.data.finishedAudiobooks.length > 0 ||
    sections.value.some((section) => props.failed.has(section)),
);
// names only the media types that have a card
const heading = computed(() => {
  const hasAudiobooks =
    hasContent("finishedAudiobooks") ||
    hasContent("audiobookListeningTime") ||
    people.value.length > 0;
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
