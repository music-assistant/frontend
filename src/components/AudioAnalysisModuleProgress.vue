<template>
  <div
    v-if="coverage?.available && coverage.hasData"
    class="mt-2 flex max-w-[520px] flex-col gap-2"
    data-testid="aa-module-progress"
  >
    <div class="flex items-center justify-between gap-4 text-xs">
      <span
        class="text-muted-foreground truncate"
        data-testid="aa-module-progress-state"
      >
        {{ state }}
      </span>
      <span
        class="text-foreground shrink-0 font-medium tabular-nums"
        data-testid="aa-module-progress-pct"
      >
        {{ coverage.coveragePct }}%
      </span>
    </div>
    <Progress :model-value="coverage.coveragePct" class="h-2" />
  </div>
</template>

<script setup lang="ts">
import { Progress } from "@/components/ui/progress";
import type { ProviderCoverageRow } from "@/composables/audio-analysis/useAudioAnalysisCoverage";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { formatCount } from "@/helpers/statistics_format";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

/**
 * How far the analysis of a module has got, with the number of tracks still
 * waiting. Renders nothing for a module that is not available or has no
 * tracks to analyze.
 */
const props = defineProps<{
  // the coverage of the module; omitted while it is not known
  coverage?: ProviderCoverageRow;
}>();

const locale = useCanonicalLocale();

const state = computed(() => {
  const pending = props.coverage?.pending ?? 0;
  return pending
    ? $t("settings.audio_analysis_coverage.waiting", pending, {
        named: { count: formatCount(pending, locale.value) },
      })
    : $t("settings.audio_analysis_coverage.up_to_date");
});
</script>
