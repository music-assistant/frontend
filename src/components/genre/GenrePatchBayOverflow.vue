<template>
  <div
    class="flex w-fit max-w-full items-center"
    :class="vertical ? 'flex-col-reverse gap-1' : 'ml-auto gap-2'"
  >
    <Sheet v-if="vertical" v-model:open="open">
      <SheetTrigger as-child>
        <button
          type="button"
          :class="[PILL_CLASS, VERTICAL_CLASS]"
          :aria-label="ariaLabel"
        >
          {{ label }}
        </button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        class="max-h-[80vh] p-4"
        :aria-describedby="undefined"
        @open-auto-focus="preventOnScreenKeyboardOnOpen"
      >
        <SheetTitle>{{
          $t("genre_manage.patchbay_overflow_title")
        }}</SheetTitle>
        <GenrePatchBayOverflowList
          :tags="tags"
          :total="total"
          :has-more="hasMore"
          :genre-id="genreId"
          :genre-name="genreName"
          @pick="pick"
          @show-more="emit('showMore')"
          @open-list="emit('openList')"
        />
      </SheetContent>
    </Sheet>
    <Popover v-else v-model:open="open">
      <PopoverTrigger as-child>
        <button
          type="button"
          :class="[PILL_CLASS, 'rounded-2xl px-3.5 py-1.5 text-base']"
          :aria-label="ariaLabel"
        >
          {{ label }}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="end"
        class="w-96"
        :aria-label="$t('genre_manage.patchbay_overflow_title')"
        @open-auto-focus="preventOnScreenKeyboardOnOpen"
      >
        <GenrePatchBayOverflowList
          :tags="tags"
          :total="total"
          :has-more="hasMore"
          :genre-id="genreId"
          :genre-name="genreName"
          @pick="pick"
          @show-more="emit('showMore')"
          @open-list="emit('openList')"
        />
      </PopoverContent>
    </Popover>
    <span
      data-jack="overflow"
      class="shrink-0"
      :class="[JACK_CLASS, MUTED_JACK_CLASS]"
    ></span>
  </div>
</template>

<script setup lang="ts">
import GenrePatchBayOverflowList from "@/components/genre/GenrePatchBayOverflowList.vue";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { preventOnScreenKeyboardOnOpen } from "@/helpers/dialog_focus";
import {
  JACK_CLASS,
  MUTED_JACK_CLASS,
  VERTICAL_PILL_SIZE_CLASS,
} from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

const PILL_CLASS =
  "focus-visible:ring-ring/50 border border-dashed bg-[rgba(var(--v-theme-on-surface),0.05)] text-muted-foreground outline-none hover:bg-accent focus-visible:ring-[3px]";
// the same upright pill as the source genres in the rotated bay
const VERTICAL_CLASS = [
  VERTICAL_PILL_SIZE_CLASS,
  "flex items-center justify-center rotate-180 rounded-full py-3 text-sm [writing-mode:vertical-rl]",
];

const props = defineProps<{
  hiddenCount: number;
  tags: GenreTag[];
  total: number;
  hasMore: boolean;
  genreId: number;
  genreName: string;
  vertical: boolean;
}>();
const emit = defineEmits<{
  pick: [tag: GenreTag];
  showMore: [];
  openList: [];
}>();

const { t } = useI18n();
const open = ref(false);
const label = computed(() =>
  t("genre_manage.patchbay_overflow", { count: props.hiddenCount }),
);

const ariaLabel = computed(() =>
  t("genre_manage.patchbay_overflow_label", { count: props.hiddenCount }),
);

const pick = (tag: GenreTag) => {
  open.value = false;
  emit("pick", tag);
};
</script>
