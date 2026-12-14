<!--
  What the queue plays from: the sources of an endless mix, otherwise the
  containers the playing and the picked upcoming items came from.
-->
<template>
  <div
    v-if="contextItems.length"
    class="flex min-w-0 items-center gap-2.5 px-2"
  >
    <OrbitIcon
      v-if="dynamicModeActive"
      class="-mr-1 size-3.5 shrink-0 text-primary"
      aria-hidden="true"
    />
    <span
      class="shrink-0 text-[0.7rem] font-semibold tracking-[0.06em] text-overlay-foreground/65 uppercase"
    >
      {{ dynamicModeActive ? $t("endless_mix_of") : $t("queue_playing_from") }}
    </span>

    <!-- several: one trigger naming them all, the menu links each -->
    <DropdownMenu v-if="contextItems.length > 1">
      <DropdownMenuTrigger as-child>
        <button
          type="button"
          :class="cn(NAMES_CLASS, LINK_CLASS, 'flex items-center gap-1')"
        >
          <span class="truncate">{{ names }}</span>
          <ChevronDownIcon
            class="size-3 shrink-0 opacity-65"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem
          v-for="entry in contextItems"
          :key="entry.item.uri"
          :disabled="!entry.openable"
          @select="openItem(entry.item)"
        >
          <component :is="entry.icon" v-if="entry.icon" aria-hidden="true" />
          <span>{{ entry.item.name }}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <!-- single with a details page: the name is the link -->
    <button
      v-else-if="contextItems[0].openable"
      type="button"
      :class="cn(NAMES_CLASS, LINK_CLASS, 'truncate')"
      :title="names"
      @click="openItem(contextItems[0].item)"
    >
      {{ names }}
    </button>
    <!-- single without a details page (e.g. a folder): plain text -->
    <span v-else :class="cn(NAMES_CLASS, 'truncate')" :title="names">
      {{ names }}
    </span>

    <span
      class="h-px flex-1 bg-overlay-foreground/18"
      aria-hidden="true"
    ></span>
  </div>
</template>

<script setup lang="ts">
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getMediaTypeIcon } from "@/helpers/media_type_icon";
import { useQueueModes } from "@/layouts/default/PlayerOSD/useQueueModes";
import { cn } from "@/lib/utils";
import type { ItemMapping } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import router from "@/plugins/router";
import { store } from "@/plugins/store";
import { ChevronDownIcon, OrbitIcon } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  // the containers of a queue that is not an endless mix
  containers: ItemMapping[];
}>();

// py-2 is the touch target and gives the row its height
const NAMES_CLASS = "min-w-0 py-2 text-xs font-medium text-overlay-foreground";
// the padding widens the touch target of a short name, the margin undoes its offset
const LINK_CLASS =
  "-mx-2 cursor-pointer px-2 text-left hover:underline focus-visible:outline-2 focus-visible:outline-primary";

interface ContextItem {
  item: ItemMapping;
  icon: ReturnType<typeof getMediaTypeIcon>;
  // details pages are routed by the item's media type
  openable: boolean;
}

const { dynamicModeActive, sources } = useQueueModes();

const contextItems = computed<ContextItem[]>(() =>
  (dynamicModeActive.value ? sources.value : props.containers).map((item) => ({
    item,
    icon: getMediaTypeIcon(item.media_type),
    openable: router.hasRoute(item.media_type),
  })),
);
const names = computed(() =>
  contextItems.value.map(({ item }) => item.name).join(", "),
);

const openItem = (item: ItemMapping) => {
  store.showFullscreenPlayer = false;
  router.push({
    name: item.media_type,
    params: { itemId: item.item_id, provider: item.provider },
  });
};
</script>
