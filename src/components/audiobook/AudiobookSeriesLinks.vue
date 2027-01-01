<template>
  <div
    ref="scroller"
    :class="[
      fadeClass,
      { 'cursor-grabbing select-none [&_a]:cursor-grabbing': dragging },
    ]"
    class="mt-2 flex gap-2 overflow-x-auto overscroll-x-contain max-[769px]:[scrollbar-width:none] max-[769px]:[&::-webkit-scrollbar]:hidden"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @click.capture="onClickCapture"
    @dragstart.prevent
  >
    <Button
      v-for="{ book, sequence } in links"
      :key="book.uri"
      as-child
      variant="secondary"
      size="sm"
      class="h-auto min-h-9 py-2"
    >
      <RouterLink
        :to="{
          name: 'audiobook',
          params: { provider: book.provider, itemId: book.item_id },
        }"
      >
        <span
          v-if="sequence != null"
          class="shrink-0 border-e border-foreground/30 pe-2 leading-4 font-bold tabular-nums"
        >
          <span aria-hidden="true">{{ sequence }}</span>
          <span class="sr-only">{{
            $t("audiobook_series_book_number", [sequence])
          }}</span>
        </span>
        <span>{{ book.name }}</span>
        <ChevronRight
          class="size-4 opacity-60 rtl:rotate-180"
          aria-hidden="true"
        />
      </RouterLink>
    </Button>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { useDragScroll } from "@/composables/useDragScroll";
import { useScrollFade } from "@/composables/useScrollFade";
import type { Audiobook } from "@/plugins/api/interfaces";
import { ChevronRight } from "@lucide/vue";
import { computed, onMounted, useTemplateRef } from "vue";
import { RouterLink } from "vue-router";

const props = defineProps<{
  books: Audiobook[];
  title: string;
  initialIndex: number;
}>();
const scroller = useTemplateRef<HTMLElement>("scroller");
const fadeClass = useScrollFade(scroller);
const { dragging, onPointerDown, onPointerMove, onPointerUp, onClickCapture } =
  useDragScroll(scroller);
const links = computed(() =>
  props.books.map((book) => ({
    book,
    sequence: book.metadata.collections?.find(
      (item) =>
        item.title === props.title && String(item.sequence ?? "").trim(),
    )?.sequence,
  })),
);

onMounted(async () => {
  if (!props.initialIndex) return;
  await document.fonts.ready;
  const row = scroller.value;
  if (!row || row.scrollWidth <= row.clientWidth) return;
  const previous = row.children[props.initialIndex];
  if (!previous) return;
  const edge = getComputedStyle(row).direction === "rtl" ? "right" : "left";
  row.scrollLeft +=
    previous.getBoundingClientRect()[edge] - row.getBoundingClientRect()[edge];
});
</script>
