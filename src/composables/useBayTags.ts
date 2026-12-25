import { api } from "@/plugins/api";
import type { GenreTag } from "@/plugins/api/interfaces";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

const PAGE_SIZE = 40;

/** The source tags of a genre, a page longer on every `showMore`. */
export const useBayTags = function (genreItemId: () => string) {
  const { t } = useI18n();
  const limit = ref(PAGE_SIZE);
  const tags = ref<GenreTag[]>([]);
  const total = ref(0);
  const unusedAliases = ref<string[]>([]);
  const loading = ref(true);
  const hasMore = computed(() => tags.value.length < total.value);

  const load = async function () {
    loading.value = true;
    try {
      const page = await api.getGenreTags({
        genre_id: Number(genreItemId()),
        order_by: "count",
        limit: limit.value,
      });
      tags.value = page.items;
      total.value = page.total;
      unusedAliases.value = page.unused_aliases;
    } catch {
      toast.error(t("genre_manage.patchbay_load_failed"));
    } finally {
      loading.value = false;
    }
  };

  const showMore = () => {
    limit.value += PAGE_SIZE;
  };

  watch(
    genreItemId,
    () => {
      limit.value = PAGE_SIZE;
      return load();
    },
    { immediate: true },
  );
  watch(limit, load);

  return { tags, total, unusedAliases, loading, hasMore, load, showMore };
};
