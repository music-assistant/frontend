<template>
  <ol class="m-0 list-none p-0" role="list" :start="FIRST_RANK">
    <li
      v-for="(entry, index) in entries"
      :key="entry.item.uri"
      class="flex min-h-[58px] items-center gap-3 border-[0px] border-t-[1px] border-solid border-white/12 py-1.5 sm:min-h-[60px]"
    >
      <span class="w-3.5 shrink-0 text-sm text-white/80 tabular-nums">
        {{ FIRST_RANK + index }}
      </span>
      <SeasonalWrapArtwork :item="entry.item" class="size-10 sm:size-11" />
      <span class="flex min-w-0 flex-1 flex-col">
        <span
          class="truncate text-sm leading-5 font-medium sm:text-[15px] sm:leading-[22px]"
        >
          {{ entry.item.name }}
        </span>
        <span
          class="truncate text-xs leading-4 text-white/80 sm:text-[13px] sm:leading-[18px]"
        >
          <slot name="subtitle" :entry="entry" />
        </span>
      </span>
      <span
        class="shrink-0 text-sm text-white/85 tabular-nums sm:text-[15px]"
        aria-hidden="true"
      >
        {{ formatCount(entry.play_count, locale) }}
      </span>
      <span class="sr-only">{{ playsLabel(entry.play_count, locale) }}</span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import SeasonalWrapArtwork from "@/components/statistics/wrap/SeasonalWrapArtwork.vue";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { formatCount } from "@/helpers/statistics_format";
import { playsLabel } from "@/helpers/statistics_labels";
import type { StatisticsTopItemResult } from "@/plugins/api/interfaces";
import { computed } from "vue";

// the whole ranking; the slide shows the number one itself, so the list starts at two
const props = defineProps<{
  ranking: StatisticsTopItemResult[];
}>();
defineSlots<{
  subtitle(props: { entry: StatisticsTopItemResult }): unknown;
}>();

const FIRST_RANK = 2;
const LAST_RANK = 5;

const locale = useCanonicalLocale();
const entries = computed(() => props.ranking.slice(FIRST_RANK - 1, LAST_RANK));
</script>
