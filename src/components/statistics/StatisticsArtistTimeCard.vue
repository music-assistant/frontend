<template>
  <StatisticsTimeRankingCard
    :title="$t('statistics_artist_time')"
    :subtitle="$t('statistics_artist_time_subtitle')"
    :empty-text="$t('statistics_artist_time_empty')"
    :listening-time="listeningTime"
    :loading="loading"
    :error="error"
    :format-minutes="formatMinutes"
  />
</template>

<script setup lang="ts">
import StatisticsTimeRankingCard from "@/components/statistics/StatisticsTimeRankingCard.vue";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { formatCount } from "@/helpers/statistics_format";
import type { StatisticsListeningTimeItem } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";

defineProps<{
  listeningTime: StatisticsListeningTimeItem[];
  loading?: boolean;
  error?: boolean;
}>();

const locale = useCanonicalLocale();

function formatMinutes(value: number): string {
  const minutes = Math.round(value);
  return $t("statistics_minutes", minutes, {
    named: { count: formatCount(minutes, locale.value) },
  });
}
</script>
