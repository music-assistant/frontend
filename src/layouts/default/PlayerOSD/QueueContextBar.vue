<!--
  What the queue plays from: the sources of an endless mix, otherwise the
  containers the playing and the picked upcoming items came from.
-->
<template>
  <div
    v-if="chips.length"
    class="flex min-w-0 items-center gap-1.5 overflow-hidden px-2 pt-1 pb-2"
  >
    <InfinityIcon
      v-if="dynamicModeActive"
      class="size-3.5 shrink-0 text-primary"
      aria-hidden="true"
    />
    <span
      class="shrink-0 text-[0.7rem] font-semibold tracking-[0.06em] text-overlay-foreground/65 uppercase"
    >
      {{ dynamicModeActive ? $t("endless_mix_of") : $t("queue_playing_from") }}
    </span>
    <Badge
      v-for="chip in shownChips"
      :key="chip.item.uri"
      :as="chip.openable ? 'button' : 'span'"
      :type="chip.openable ? 'button' : undefined"
      variant="outline"
      :class="
        cn(
          CHIP_CLASS,
          'max-w-48 min-w-0 shrink',
          chip.openable && 'cursor-pointer hover:bg-overlay-muted-hover',
        )
      "
      :title="chip.item.name"
      @click="openChip(chip)"
    >
      <component :is="chip.icon" v-if="chip.icon" aria-hidden="true" />
      <span class="min-w-0 truncate">{{ chip.item.name }}</span>
    </Badge>
    <Badge
      v-if="hiddenChips.length"
      as="span"
      variant="outline"
      :class="CHIP_CLASS"
      :title="hiddenNames"
    >
      {{ $t("queue_playing_from_more", [hiddenChips.length]) }}
    </Badge>
  </div>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import { getMediaTypeIcon } from "@/helpers/media_type_icon";
import { useQueueModes } from "@/layouts/default/PlayerOSD/useQueueModes";
import { cn } from "@/lib/utils";
import type { ItemMapping } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import router from "@/plugins/router";
import { store } from "@/plugins/store";
import { InfinityIcon } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  // the containers of a queue that is not an endless mix
  containers: ItemMapping[];
}>();

const MAX_CHIPS = 3;
const CHIP_CLASS =
  "border-overlay-muted-border bg-overlay-muted text-overlay-foreground";

interface Chip {
  item: ItemMapping;
  icon: ReturnType<typeof getMediaTypeIcon>;
  // details pages are routed by the item's media type
  openable: boolean;
}

const { dynamicModeActive, sources } = useQueueModes();

const chips = computed(() =>
  dynamicModeActive.value ? sources.value : props.containers,
);
const shownChips = computed<Chip[]>(() =>
  chips.value.slice(0, MAX_CHIPS).map((item) => ({
    item,
    icon: getMediaTypeIcon(item.media_type),
    openable: router.hasRoute(item.media_type),
  })),
);
const hiddenChips = computed(() => chips.value.slice(MAX_CHIPS));
const hiddenNames = computed(() =>
  hiddenChips.value.map((item) => item.name).join(", "),
);

const openChip = (chip: Chip) => {
  if (!chip.openable) return;
  store.showFullscreenPlayer = false;
  router.push({
    name: chip.item.media_type,
    params: { itemId: chip.item.item_id, provider: chip.item.provider },
  });
};
</script>
