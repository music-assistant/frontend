<template>
  <button
    type="button"
    :aria-pressed="selected"
    :class="
      cn(
        'flex w-60 shrink-0 items-center gap-3 rounded-xl border-2 border-transparent bg-card p-2 pr-3 text-left transition-colors hover:bg-accent',
        selected && 'border-primary',
      )
    "
    @click="emit('select', tonie.key)"
  >
    <img
      v-if="imageUrl"
      :src="imageUrl"
      alt=""
      class="size-14 shrink-0 rounded-lg object-contain"
    />
    <div
      v-else
      class="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
    >
      <ToyBrick class="size-6" aria-hidden="true" />
    </div>
    <div class="min-w-0 flex-1">
      <div class="truncate font-medium">{{ tonie.name }}</div>
      <div class="flex items-center gap-1 text-xs text-muted-foreground">
        <span class="whitespace-nowrap">{{ usage }}</span>
        <Badge v-if="saving" variant="info" class="px-1.5 py-0 text-[11px]">
          {{ $t("providers.creative_tonie.card.saving") }}
        </Badge>
        <Badge
          v-else-if="failed"
          variant="destructive"
          class="px-1.5 py-0 text-[11px]"
        >
          {{ $t("providers.creative_tonie.card.failed") }}
        </Badge>
        <Badge
          v-else-if="tonie.dirty"
          variant="warning"
          class="px-1.5 py-0 text-[11px]"
        >
          {{ $t("providers.creative_tonie.card.changed") }}
        </Badge>
      </div>
      <CapacityBar
        class="mt-1.5"
        :done="tonie.seconds_present - tonie.seconds_converting"
        :converting="tonie.seconds_converting"
        :max="tonie.seconds_max"
        :over="false"
        :label="usage"
        :converting-label="$t('providers.creative_tonie.card.converting')"
      />
    </div>
  </button>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import CapacityBar from "@/components/creative-tonie/CapacityBar.vue";
import { isSaving } from "@/helpers/creative_tonie";
import { getMediaImageUrl } from "@/helpers/utils";
import { cn } from "@/lib/utils";
import type { CreativeTonie } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { ToyBrick } from "@lucide/vue";
import { computed } from "vue";

const SECONDS_PER_MINUTE = 60;

const props = defineProps<{
  tonie: CreativeTonie;
  selected: boolean;
}>();

const emit = defineEmits<{
  select: [key: string];
}>();

const imageUrl = computed(() => getMediaImageUrl(props.tonie.image));
const usage = computed(() =>
  $t("providers.creative_tonie.card.usage", [
    Math.round(props.tonie.seconds_present / SECONDS_PER_MINUTE),
    Math.round(props.tonie.seconds_max / SECONDS_PER_MINUTE),
  ]),
);
const saving = computed(() => isSaving(props.tonie));
const failed = computed(() => props.tonie.job?.state === "failed");
</script>
