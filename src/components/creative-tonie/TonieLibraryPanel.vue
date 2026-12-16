<template>
  <section
    class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card"
    :aria-label="$t('providers.creative_tonie.library.title')"
  >
    <div class="flex flex-col gap-2 border-b p-3">
      <Tabs v-model="kind">
        <TabsList>
          <TabsTrigger v-for="option in KINDS" :key="option" :value="option">
            {{ $t(`providers.creative_tonie.library.${option}`) }}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <SearchInput
        v-model="search"
        clearable
        :placeholder="$t('providers.creative_tonie.library.search')"
      />
    </div>
    <div
      class="flex items-center gap-1 px-2 py-1 text-xs text-muted-foreground"
    >
      <Button
        v-if="parent"
        variant="ghost"
        size="xs"
        :aria-label="$t('back')"
        @click="parent = null"
      >
        <ChevronLeft class="size-4" />
      </Button>
      <span class="truncate px-1">{{ pathLabel }}</span>
    </div>
    <ul class="min-h-0 flex-1 overflow-y-auto pb-2">
      <li
        v-for="item in items"
        :key="item.uri"
        class="group flex min-h-12 cursor-default items-center gap-3 px-3 py-1 hover:bg-accent"
        @dblclick="open(item)"
      >
        <div class="size-9 shrink-0 overflow-hidden rounded">
          <MediaItemThumb :item="item" />
        </div>
        <button
          type="button"
          class="flex min-w-0 flex-1 flex-col text-left"
          @click="open(item)"
        >
          <span class="truncate">{{ item.name }}</span>
          <span class="truncate text-xs text-muted-foreground">
            {{ subtitle(item) }}
          </span>
        </button>
        <span
          v-if="'duration' in item"
          class="shrink-0 text-xs tabular-nums text-muted-foreground"
        >
          {{ formatDuration(item.duration ?? 0) }}
        </span>
        <Button
          v-if="item.media_type !== MediaType.ARTIST"
          variant="ghost"
          size="icon-sm"
          :disabled="!canAdd"
          :aria-label="$t('providers.creative_tonie.library.add', [item.name])"
          :title="$t('providers.creative_tonie.library.add', [item.name])"
          @click="emit('add', [item.uri])"
        >
          <Plus class="size-4" />
        </Button>
        <ChevronRight
          v-else
          class="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </li>
      <li
        v-if="!loading && !items.length"
        class="px-4 py-8 text-center text-sm text-muted-foreground"
      >
        {{ $t("providers.creative_tonie.library.empty") }}
      </li>
      <li v-if="hasMore" class="flex justify-center p-2">
        <Button
          variant="ghost"
          size="sm"
          :disabled="loadingMore"
          @click="loadMore"
        >
          {{ $t("providers.creative_tonie.library.more") }}
        </Button>
      </li>
    </ul>
    <div class="flex items-center gap-2 border-t p-2">
      <span class="truncate px-1 text-xs text-muted-foreground">
        {{ $t("providers.creative_tonie.library.own_files_only") }}
      </span>
      <span class="flex-1"></span>
      <Button
        v-if="parent && parent.media_type !== MediaType.ARTIST"
        size="sm"
        :disabled="!canAdd"
        @click="emit('add', [parent.uri])"
      >
        <Plus class="size-4" />
        {{ $t("providers.creative_tonie.library.add_all") }}
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCreativeTonies } from "@/composables/creative-tonie/useCreativeTonies";
import {
  useTonieLibrary,
  type LibraryItem,
} from "@/composables/creative-tonie/useTonieLibrary";
import { formatDuration } from "@/helpers/utils";
import { MediaType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { ChevronLeft, ChevronRight, Plus } from "@lucide/vue";
import { computed } from "vue";

const KINDS = ["album", "playlist", "artist", "track"] as const;

defineProps<{
  canAdd: boolean;
}>();

const emit = defineEmits<{
  add: [uris: string[]];
}>();

const {
  kind,
  search,
  parent,
  items,
  loading,
  loadingMore,
  hasMore,
  loadMore,
  open,
} = useTonieLibrary(useCreativeTonies().sources);

const pathLabel = computed(() =>
  parent.value
    ? parent.value.name
    : $t(`providers.creative_tonie.library.${kind.value}`),
);

function subtitle(item: LibraryItem): string {
  if ("artists" in item && item.artists?.length) {
    return item.artists.map((artist) => artist.name).join(", ");
  }
  if (item.media_type === MediaType.PLAYLIST && "owner" in item) {
    return item.owner ?? "";
  }
  return "";
}
</script>
