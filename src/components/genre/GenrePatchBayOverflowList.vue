<template>
  <div class="flex min-h-0 flex-col gap-2 text-sm">
    <SearchInput
      v-model="query"
      :placeholder="
        $t('genre_manage.patchbay_overflow_search', { count: total })
      "
      :aria-label="
        $t('genre_manage.patchbay_overflow_search', { count: total })
      "
    />
    <ul class="m-0 max-h-80 min-h-0 list-none overflow-y-auto p-0">
      <li v-for="row in rows" :key="row.tag.tag">
        <button
          type="button"
          class="focus-visible:ring-ring/50 flex min-h-10 w-full items-center gap-2 rounded-md px-1 text-left outline-none hover:bg-accent focus-visible:ring-[3px]"
          :class="row.removed ? 'opacity-50' : ''"
          @click="emit('pick', row.tag)"
        >
          <span class="shrink-0" :class="[JACK_CLASS, MUTED_JACK_CLASS]"></span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate">{{ row.tag.tag }}</span>
            <span
              v-if="row.target"
              class="truncate text-xs text-muted-foreground"
            >
              &rarr; {{ row.target }}
            </span>
          </span>
          <span class="flex h-1 w-20 shrink-0" aria-hidden="true">
            <span
              data-bar
              class="rounded-full bg-[rgba(var(--v-theme-on-surface),0.3)]"
              :style="{ width: row.width }"
            ></span>
          </span>
          <span class="w-12 shrink-0 text-right tabular-nums">
            {{ row.tag.count.toLocaleString() }}
          </span>
        </button>
      </li>
    </ul>
    <p v-if="!rows.length && !pending" class="m-0 text-muted-foreground">
      {{ $t("genre_manage.patchbay_overflow_none") }}
    </p>
    <Button
      v-if="hasMore && !query.trim()"
      variant="ghost"
      size="sm"
      @click="emit('showMore')"
    >
      {{ $t("genre_manage.patchbay_show_more") }}
    </Button>
    <Button variant="outline" size="sm" @click="emit('openList')">
      {{ $t("genre_manage.patchbay_open_list") }}
    </Button>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { useOverflowSearch } from "@/composables/useOverflowSearch";
import {
  isAliasTag,
  isRemovedTag,
  JACK_CLASS,
  MUTED_JACK_CLASS,
} from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";
import { computed } from "vue";

const props = defineProps<{
  tags: GenreTag[];
  total: number;
  // whether the server holds source genres that are not loaded yet
  hasMore: boolean;
  genreId: number;
  genreName: string;
}>();
const emit = defineEmits<{
  pick: [tag: GenreTag];
  showMore: [];
  openList: [];
}>();

const { query, matches, pending } = useOverflowSearch({
  tags: () => props.tags,
  hasMore: () => props.hasMore,
  genreId: () => props.genreId,
});

const rows = computed(() => {
  const sorted = [...matches.value].sort((a, b) => b.count - a.count);
  // a log scale, or a genre's own name dwarfs every other bar into a dot
  const largest = Math.log1p(Math.max(1, ...sorted.map((tag) => tag.count)));
  return sorted.map((tag) => ({
    tag,
    // like the pills: only an alias is marked, with the genre's display name
    target: isAliasTag(tag, props.genreId, props.genreName)
      ? props.genreName
      : null,
    width: `${(Math.log1p(tag.count) / largest) * 100}%`,
    removed: isRemovedTag(tag),
  }));
});
</script>
