import { api } from "@/plugins/api";
import type { GenreTag } from "@/plugins/api/interfaces";
import { useTimeoutFn } from "@vueuse/core";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

export const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_LIMIT = 40;

interface SearchSources {
  tags: () => GenreTag[];
  // whether the server holds source genres that are not loaded yet
  hasMore: () => boolean;
  genreId: () => number;
}

/** Searches the loaded source genres, or asks the server while not all are loaded. */
export const useOverflowSearch = function ({
  tags,
  hasMore,
  genreId,
}: SearchSources) {
  const { t } = useI18n();
  const query = ref("");
  const found = ref<GenreTag[]>([]);
  // a server search is typed but not answered yet
  const pending = ref(false);

  const search = async function () {
    const text = query.value.trim();
    try {
      const page = await api.getGenreTags({
        genre_id: genreId(),
        search: text,
        order_by: "count",
        limit: SEARCH_LIMIT,
      });
      // a stale answer must not replace the one for what is typed now
      if (text !== query.value.trim()) return;
      found.value = page.items;
      pending.value = false;
    } catch {
      if (text !== query.value.trim()) return;
      pending.value = false;
      toast.error(t("genre_manage.patchbay_load_failed"));
    }
  };
  const { start, stop } = useTimeoutFn(search, SEARCH_DEBOUNCE_MS, {
    immediate: false,
  });

  // the previous answer stays up while the next one is on its way
  watch(query, () => {
    pending.value = !!query.value.trim() && hasMore();
    if (pending.value) return start();
    found.value = [];
    stop();
  });

  const matches = computed(() => {
    const text = query.value.trim().toLowerCase();
    if (text && hasMore()) return found.value;
    return tags().filter((tag) => tag.tag.toLowerCase().includes(text));
  });

  return { query, matches, pending };
};
