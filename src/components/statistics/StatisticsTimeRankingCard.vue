<template>
  <StatisticsCard
    prominent
    :title="title"
    :loading="loading"
    :error="error"
    :empty="rows.length === 0"
    :empty-text="emptyText"
    min-height-class="min-h-[240px]"
    class="px-6 py-5"
  >
    <template #title-info>
      <slot name="title-info" />
    </template>
    <template #header>
      <slot name="header" />
    </template>
    <ul class="m-0 flex list-none flex-col gap-2 p-0" :aria-label="title">
      <li v-for="row in rows" :key="row.key" class="flex items-center gap-3">
        <component
          :is="row.item ? 'button' : 'span'"
          :type="row.item ? 'button' : undefined"
          class="relative flex h-[34px] min-w-0 flex-1 items-center border-0 bg-transparent p-0 text-left text-foreground"
          :class="
            row.item
              ? 'cursor-pointer hover:[&>.bar-label]:underline focus-visible:outline-2 focus-visible:outline-primary'
              : ''
          "
          @click="row.item && openItem(row.item, $event)"
        >
          <span
            class="absolute inset-y-0 left-0 rounded-md"
            :class="row.barClass"
            :style="{ width: `${row.width}%` }"
            aria-hidden="true"
          ></span>
          <span
            class="bar-label relative truncate pl-3 text-[13px] font-medium"
            >{{ row.name }}</span
          >
        </component>
        <span
          class="shrink-0 text-right text-[13px] whitespace-nowrap text-muted-foreground tabular-nums"
        >
          {{ row.durationLabel }}
        </span>
      </li>
    </ul>
  </StatisticsCard>
</template>

<script setup lang="ts">
import StatisticsCard from "@/components/statistics/StatisticsCard.vue";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { handleMediaItemClick } from "@/helpers/media_item_actions";
import { formatListeningDuration } from "@/helpers/statistics_format";
import { sharePercent } from "@/helpers/statistics_rankings";
import type {
  ItemMapping,
  StatisticsListeningTimeItem,
} from "@/plugins/api/interfaces";
import { computed } from "vue";

const props = defineProps<{
  title: string;
  emptyText: string;
  listeningTime: StatisticsListeningTimeItem[];
  loading?: boolean;
  error?: boolean;
}>();

interface TimeRankingRow {
  // two items can share a name
  key: string;
  name: string;
  durationLabel: string;
  width: number;
  barClass: string;
  item?: ItemMapping;
}

// the longest bar strongest, fading down the list
const BAR_CLASSES = [
  "bg-primary/90",
  "bg-primary/75",
  "bg-primary/60",
  "bg-primary/50",
  "bg-primary/40",
  "bg-primary/30",
  "bg-primary/25",
];

const locale = useCanonicalLocale();
const rows = computed<TimeRankingRow[]>(() => {
  const longest = props.listeningTime[0]?.minutes ?? 0;
  // a few seconds would read as 0 min
  const listened = props.listeningTime.filter(
    (entry) => Math.round(entry.minutes) > 0,
  );
  return listened.map((entry, index) => ({
    key: entry.item?.uri ?? entry.name,
    name: entry.name,
    durationLabel: formatListeningDuration(entry.minutes, locale.value),
    width: sharePercent(entry.minutes, longest),
    barClass: BAR_CLASSES[Math.min(index, BAR_CLASSES.length - 1)],
    item: entry.item ?? undefined,
  }));
});

function openItem(item: ItemMapping, event: MouseEvent): void {
  handleMediaItemClick(item, event.clientX, event.clientY);
}
</script>
