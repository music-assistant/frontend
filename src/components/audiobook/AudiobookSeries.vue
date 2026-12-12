<template>
  <section
    v-if="series.length || loading"
    :aria-busy="loading"
    class="grid gap-4 px-[28px] pt-5 pb-2 max-[769px]:px-[16px] max-[769px]:pt-4 max-[769px]:pb-1"
  >
    <template v-if="loading && !series.length">
      <div v-for="{ title } in memberships" :key="title" aria-hidden="true">
        <Skeleton class="h-5 w-56 max-w-full" />
        <Skeleton class="mt-2 h-9 w-2/3" />
      </div>
    </template>
    <div
      v-for="entry in series"
      :key="entry.collection.item_id"
      class="min-w-0"
    >
      <div class="flex items-start gap-2 text-sm text-muted-foreground">
        <Library :size="16" class="mt-0.5 shrink-0" aria-hidden="true" />
        <div class="min-w-0">
          {{ $t("audiobook_part_of_series") }}
          <RouterLink
            :to="{
              name: 'collection',
              params: { provider: 'library', itemId: entry.collection.item_id },
            }"
            class="break-words font-medium text-foreground no-underline underline-offset-4 hover:underline focus-visible:underline"
          >
            {{ entry.collection.name }}
          </RouterLink>
          <span v-if="entry.sequence != null">
            · {{ $t("audiobook_series_book_number", [entry.sequence]) }}
          </span>
        </div>
      </div>
      <AudiobookSeriesLinks
        v-if="entry.otherBooks.length"
        :key="book.uri"
        :books="entry.otherBooks"
        :title="entry.collection.name"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import AudiobookSeriesLinks from "@/components/audiobook/AudiobookSeriesLinks.vue";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import {
  MediaType,
  type Audiobook,
  type MediaCollection,
  type MediaItemCollection,
} from "@/plugins/api/interfaces";
import { Library } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { toast } from "vue-sonner";

interface Props {
  book: Audiobook;
}

interface SeriesPreview {
  collection: Pick<MediaCollection<Audiobook>, "item_id" | "name">;
  sequence: number | string | null;
  otherBooks: Audiobook[];
}

const PREVIEW_SIZE = 5;
const MEDIA_NOT_FOUND_ERROR_CODE = 2;
const props = defineProps<Props>();
const series = ref<SeriesPreview[]>([]);
const loading = ref(false);
const memberships = computed(() => {
  const byTitle = new Map<string, MediaItemCollection>();
  for (const { title, sequence } of props.book.metadata.collections ?? []) {
    const number =
      typeof sequence === "string" ? sequence.trim() || null : sequence;
    if (byTitle.get(title)?.sequence == null) {
      byTitle.set(title, { title, sequence: number });
    }
  }
  return [...byTitle.values()];
});

watch(
  [() => props.book.uri, () => JSON.stringify(memberships.value)],
  async ([uri], [previousUri], onCleanup) => {
    const entries = memberships.value;
    if (uri !== previousUri) series.value = [];
    if (props.book.provider !== "library" || !entries.length) {
      series.value = [];
      loading.value = false;
      return;
    }
    let active = true;
    onCleanup(() => (active = false));
    loading.value = true;

    const results = await Promise.allSettled(
      entries.map(async ({ title, sequence }) => {
        // The server identifies existing audiobook collections by type and title.
        const collection = await api.getAudiobookCollection(
          `${MediaType.AUDIOBOOK}___${title}`,
          undefined,
          0,
          undefined,
          undefined,
          { suppressGlobalError: true },
        );
        // Volume numbers may have gaps or be missing. Use the library's order.
        const index = collection.items.findIndex((book) => book.uri === uri);
        const start = Math.max(
          0,
          Math.min(
            index - Math.floor(PREVIEW_SIZE / 2),
            collection.items.length - PREVIEW_SIZE - 1,
          ),
        );
        return {
          collection: { item_id: collection.item_id, name: collection.name },
          sequence,
          otherBooks: collection.items
            .slice(start, start + PREVIEW_SIZE + 1)
            .filter((book) => book.uri !== uri)
            .slice(0, PREVIEW_SIZE),
        };
      }),
    );
    if (!active) return;
    loading.value = false;
    series.value = results.flatMap((result, index) => {
      if (result.status === "fulfilled") return [result.value];
      if (
        result.reason instanceof ApiCommandError &&
        result.reason.error_code === MEDIA_NOT_FOUND_ERROR_CODE
      )
        return [];
      toast.error(String(result.reason));
      return series.value.filter(
        (entry) => entry.collection.name === entries[index]?.title,
      );
    });
  },
  { immediate: true },
);
</script>
