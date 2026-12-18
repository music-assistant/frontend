<template>
  <section
    class="relative flex min-h-[104px] items-end md:min-h-28 gap-3 overflow-hidden rounded-2xl border text-white max-md:px-4 max-md:py-3.5 md:px-6 md:py-5"
    :aria-label="title"
    data-testid="seasonal-wrap-banner"
  >
    <SeasonalWrapBackdrop :image="artwork[0]" />
    <div class="relative flex min-w-0 flex-1 flex-col self-stretch">
      <div
        class="mb-auto flex items-center gap-1.5 text-[11px] leading-4 font-bold tracking-[0.6px] uppercase opacity-95"
      >
        <Calendar class="size-3 shrink-0" aria-hidden="true" />
        <span class="truncate">{{ $t("statistics_wrap_headline_kind") }}</span>
      </div>
      <h2
        class="m-0 mt-3.5 truncate text-lg leading-[1.1] font-black tracking-[-0.5px]"
      >
        {{ $t("statistics_wrap_ready", { months }) }}
      </h2>
      <p class="m-0 mt-1 truncate text-xs leading-4 opacity-85">
        {{ summaryLabel }}
      </p>
    </div>
    <Button size="sm" class="relative" @click="open = true">
      {{ $t("statistics_wrap_view") }}
    </Button>
  </section>
</template>

<script setup lang="ts">
import SeasonalWrapBackdrop from "@/components/statistics/wrap/SeasonalWrapBackdrop.vue";
import { Button } from "@/components/ui/button";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { formatCount } from "@/helpers/statistics_format";
import type { StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Calendar } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  wrap: StatisticsSeasonalWrap;
}>();

const { open, months, hours, artwork } = useSeasonalWrap();
const locale = useCanonicalLocale();

const title = computed(() =>
  $t("statistics_wrap_title", { months: months.value }),
);
const summaryLabel = computed(() => {
  const plays = props.wrap.summary.total_plays;
  return $t("statistics_wrap_banner_summary", {
    hours: hours.value,
    plays: $t("statistics_plays", plays, {
      named: { count: formatCount(plays, locale.value) },
    }),
  });
});
</script>
