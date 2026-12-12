<template>
  <section
    v-if="series.length"
    class="grid gap-4 px-[28px] pt-5 pb-2 max-[769px]:px-[16px] max-[769px]:pt-4 max-[769px]:pb-1"
  >
    <div v-for="entry in series" :key="entry.collection.item_id">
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
      <div
        v-if="entry.otherBooks.length"
        class="mt-2 flex flex-wrap gap-2 ps-6"
      >
        <Button
          v-for="other in entry.otherBooks"
          :key="other.uri"
          as-child
          variant="secondary"
          size="sm"
          class="h-auto min-h-9 max-w-full py-2 text-start whitespace-normal"
        >
          <RouterLink
            :to="{
              name: 'audiobook',
              params: { provider: other.provider, itemId: other.item_id },
            }"
          >
            <span class="min-w-0 wrap-anywhere">{{ other.name }}</span>
            <ChevronRight
              class="size-4 opacity-60 rtl:rotate-180"
              aria-hidden="true"
            />
          </RouterLink>
        </Button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { api } from "@/plugins/api";
import {
  MediaType,
  type Audiobook,
  type MediaCollection,
} from "@/plugins/api/interfaces";
import { ChevronRight, Library } from "@lucide/vue";
import { ref, watch } from "vue";
import { RouterLink } from "vue-router";

interface Props {
  book: Audiobook;
}

interface SeriesPreview {
  collection: MediaCollection<Audiobook>;
  sequence: number | string | null;
  otherBooks: Audiobook[];
}

const PREVIEW_SIZE = 5;
const props = defineProps<Props>();
const series = ref<SeriesPreview[]>([]);

watch(
  [() => props.book.uri, () => props.book.metadata.collections],
  async ([uri, memberships], _previous, onCleanup) => {
    let active = true;
    onCleanup(() => (active = false));
    series.value = [];
    if (props.book.provider !== "library" || !memberships?.length) return;

    const results = await Promise.allSettled(
      memberships.map(async ({ title, sequence }) => {
        // The server identifies existing audiobook collections by type and title.
        const collection = await api.getAudiobookCollection(
          `${MediaType.AUDIOBOOK}___${title}`,
          undefined,
          PREVIEW_SIZE + 1,
          undefined,
          undefined,
          { suppressGlobalError: true },
        );
        return {
          collection,
          sequence,
          otherBooks: collection.items
            .filter((book) => book.uri !== uri)
            .slice(0, PREVIEW_SIZE),
        };
      }),
    );
    if (active) {
      series.value = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
    }
  },
  { immediate: true },
);
</script>
