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
          @click="emit('pick', row.tag.tag)"
        >
          <span
            class="shrink-0"
            :class="[JACK_CLASS, row.colour ? '' : MUTED_JACK_CLASS]"
            :style="{ borderColor: row.colour }"
          ></span>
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
    <p v-if="!rows.length" class="m-0 text-muted-foreground">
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
  isRemovedTag,
  JACK_CLASS,
  MUTED_JACK_CLASS,
  tagColour,
} from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";
import { computed } from "vue";

const GENRE_SEPARATOR = ", ";

const props = defineProps<{
  // the loaded source genres, the colours follow their order
  tags: GenreTag[];
  total: number;
  genreId: number;
}>();
const emit = defineEmits<{
  pick: [tag: string];
  showMore: [];
  openList: [];
}>();

const hasMore = computed(() => props.tags.length < props.total);
const { query, matches } = useOverflowSearch({
  tags: () => props.tags,
  hasMore: () => hasMore.value,
  genreId: () => props.genreId,
});

const rows = computed(() => {
  const sorted = [...matches.value].sort((a, b) => b.count - a.count);
  const largest = Math.max(1, ...sorted.map((tag) => tag.count));
  return sorted.map((tag) => {
    const index = props.tags.findIndex((loaded) => loaded.tag === tag.tag);
    return {
      tag,
      colour: index < 0 ? undefined : tagColour(index),
      target: tag.genres.map((genre) => genre.name).join(GENRE_SEPARATOR),
      width: `${(tag.count / largest) * 100}%`,
      removed: isRemovedTag(tag),
    };
  });
});
</script>
