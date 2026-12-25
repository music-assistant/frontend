<template>
  <div class="space-y-1.5">
    <SearchInput
      v-model="query"
      :class="SOCKET_CLASS"
      :placeholder="$t('genre_manage.patchbay_plug_placeholder')"
      :aria-label="$t('genre_manage.patchbay_plug_placeholder')"
    />
    <ul
      v-if="query.trim()"
      class="m-0 list-none p-0"
      :class="
        vertical ? 'flex flex-wrap items-start gap-x-2 gap-y-4' : 'space-y-1'
      "
    >
      <li
        v-if="!results.length"
        class="text-right text-[13px] text-[rgba(var(--v-theme-on-surface),0.6)]"
      >
        {{ $t("genre_manage.patchbay_plug_none") }}
      </li>
      <li v-for="tag in results" :key="tag.tag">
        <div
          class="flex w-fit max-w-full items-center"
          :class="vertical ? 'flex-col-reverse gap-1' : 'ml-auto gap-2'"
          @pointerdown="emit('press', $event, tag)"
        >
          <button
            type="button"
            class="focus-visible:ring-ring/50 flex min-w-0 gap-1.5 border outline-none hover:bg-accent focus-visible:ring-[3px]"
            :class="
              vertical
                ? VERTICAL_RESULT_CLASS
                : 'items-baseline rounded-2xl px-3.5 py-1.5 text-base'
            "
            @click="emit('pick', tag)"
          >
            <span class="min-h-0 min-w-0 truncate">{{ tag.tag }}</span>
            <span
              class="min-h-0 min-w-0 truncate text-muted-foreground"
              :class="detailClass"
            >
              {{ currentDestination(tag) }}
            </span>
            <span
              class="shrink-0 text-muted-foreground tabular-nums"
              :class="detailClass"
            >
              {{ tag.count.toLocaleString() }}
            </span>
          </button>
          <span
            :data-jack="`plug:${tag.tag}`"
            class="shrink-0 cursor-grab"
            :class="[JACK_CLASS, MUTED_JACK_CLASS]"
          ></span>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { SearchInput } from "@/components/ui/search-input";
import {
  JACK_CLASS,
  MUTED_JACK_CLASS,
  VERTICAL_PILL_SIZE_CLASS,
} from "@/helpers/genre_patchbay";
import { api } from "@/plugins/api";
import type { GenreTag } from "@/plugins/api/interfaces";
import { useDebounceFn } from "@vueuse/core";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_LIMIT = 20;
const GENRE_SEPARATOR = ", ";
// chip-shaped, with a primary outline so it reads as the way to add one
const SOCKET_CLASS =
  "h-9.5 rounded-2xl shadow-none [&_input]:text-base border-[rgba(var(--v-theme-primary),0.6)] bg-[rgba(var(--v-theme-primary),0.06)]";

// the same upright pill as the source genres in the rotated bay
const VERTICAL_RESULT_CLASS = [
  VERTICAL_PILL_SIZE_CLASS,
  "items-center rotate-180 rounded-full py-3 text-sm [writing-mode:vertical-rl]",
];

const props = defineProps<{ genreId: number; vertical: boolean }>();
const detailClass = computed(() => (props.vertical ? "text-xs" : "text-sm"));
const emit = defineEmits<{
  pick: [tag: GenreTag];
  press: [event: PointerEvent, tag: GenreTag];
}>();

const { t } = useI18n();
const query = ref("");
const results = ref<GenreTag[]>([]);

const currentDestination = (tag: GenreTag) =>
  tag.genres.length
    ? t("genre_manage.patchbay_plug_now_in", {
        genres: tag.genres.map((genre) => genre.name).join(GENRE_SEPARATOR),
      })
    : t("genre_manage.patchbay_plug_unmapped");

const search = useDebounceFn(async (text: string) => {
  try {
    const page = await api.getGenreTags({
      search: text,
      order_by: "count",
      limit: SEARCH_LIMIT,
    });
    // a stale answer must not replace the one for what is typed now
    if (text !== query.value.trim()) return;
    results.value = page.items.filter(
      (tag) => !tag.genres.some((genre) => genre.genre_id === props.genreId),
    );
  } catch {
    toast.error(t("genre_manage.patchbay_load_failed"));
  }
}, SEARCH_DEBOUNCE_MS);

watch(query, (text) => {
  const trimmed = text.trim();
  if (!trimmed) {
    results.value = [];
    return;
  }
  void search(trimmed);
});
</script>
