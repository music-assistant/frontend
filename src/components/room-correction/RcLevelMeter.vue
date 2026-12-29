<template>
  <div class="grid gap-1.5">
    <div
      class="flex items-center justify-between gap-3 text-xs text-muted-foreground"
    >
      <span class="truncate">{{
        label ?? $t("room_correction.measure.level")
      }}</span>
      <span class="shrink-0 tabular-nums">{{ levelText }}</span>
    </div>
    <div class="relative">
      <Progress
        :model-value="percent(dbfs)"
        class="h-1.5"
        :aria-label="label ?? $t('room_correction.measure.level')"
        :get-value-label="() => levelText"
      />
      <span
        v-if="typeof limitDbfs === 'number'"
        class="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
        :style="{ left: `${percent(limitDbfs)}%` }"
        aria-hidden="true"
      ></span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Progress } from "@/components/ui/progress";
import { $t } from "@/plugins/i18n";

const props = defineProps<{
  dbfs: number;
  label?: string;
  limitDbfs?: number | null;
}>();

const FLOOR_DBFS = -80;

const levelText = computed(() =>
  $t("room_correction.measure.dbfs", { value: Math.round(props.dbfs) }),
);

function percent(dbfs: number): number {
  return Math.min(100, Math.max(0, (1 - dbfs / FLOOR_DBFS) * 100));
}
</script>
