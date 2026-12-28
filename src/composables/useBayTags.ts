import { api } from "@/plugins/api";
import {
  EventType,
  TaskStatus,
  type BackgroundTask,
  type EventMessage,
  type GenreTag,
  type GenreTagMediaCounts,
} from "@/plugins/api/interfaces";
import { useTimeoutFn } from "@vueuse/core";
import { computed, onScopeDispose, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

const PAGE_SIZE = 40;
export const RELOAD_DEBOUNCE_MS = 500;
const GENRE_SCAN_TASK_DOMAIN = "genre_mapping_scan";
const ACTIVE_STATUSES: ReadonlySet<TaskStatus> = new Set([
  TaskStatus.PENDING,
  TaskStatus.RUNNING,
]);
const NO_ITEMS: GenreTagMediaCounts = { track: 0, album: 0, artist: 0 };

/**
 * The source tags of a genre, a page longer on every `showMore`, loaded again
 * when the genre changes or a genre scan finishes.
 */
export const useBayTags = function (
  genreItemId: () => string,
  genreUri: () => string,
) {
  const { t } = useI18n();
  const limit = ref(PAGE_SIZE);
  const loaded = ref<GenreTag[]>([]);
  // one picked from a search, beyond the loaded page
  const pinned = ref<GenreTag | null>(null);
  const tags = computed(() =>
    pinned.value ? [...loaded.value, pinned.value] : loaded.value,
  );
  const total = ref(0);
  const unusedAliases = ref<string[]>([]);
  const inherited = ref<GenreTagMediaCounts>(NO_ITEMS);
  const loading = ref(true);
  const hasMore = computed(() => loaded.value.length < total.value);

  // only the answer to the newest request counts
  let latestLoad = 0;
  const load = async function () {
    const current = ++latestLoad;
    loading.value = true;
    try {
      const page = await api.getGenreTags({
        genre_id: Number(genreItemId()),
        order_by: "count",
        limit: limit.value,
      });
      if (current !== latestLoad) return;
      loaded.value = page.items;
      if (page.items.some((row) => row.tag === pinned.value?.tag))
        pinned.value = null;
      total.value = page.total;
      unusedAliases.value = page.unused_aliases;
      inherited.value = page.inherited;
    } catch {
      if (current === latestLoad)
        toast.error(t("genre_manage.patchbay_load_failed"));
    } finally {
      if (current === latestLoad) loading.value = false;
    }
  };

  const showMore = () => {
    limit.value += PAGE_SIZE;
  };

  watch(
    genreItemId,
    () => {
      pinned.value = null;
      // a changed limit loads through its own watcher
      if (limit.value === PAGE_SIZE) return load();
      limit.value = PAGE_SIZE;
    },
    { immediate: true },
  );
  watch(limit, load);

  const { start: scheduleReload } = useTimeoutFn(load, RELOAD_DEBOUNCE_MS, {
    immediate: false,
  });
  const unsubscribeGenre = api.subscribe(
    EventType.MEDIA_ITEM_UPDATED,
    (event: EventMessage) => {
      if (event.object_id === genreUri()) scheduleReload();
    },
  );
  // a library sync queues a genre scan, which is what changes the mappings
  const activeScans = new Set<string>();
  const unsubscribeTasks = api.subscribe(
    EventType.TASKS_UPDATED,
    (event: EventMessage) => {
      for (const task of event.data as BackgroundTask[]) {
        if (task.metadata.task_domain !== GENRE_SCAN_TASK_DOMAIN) continue;
        if (ACTIVE_STATUSES.has(task.status)) activeScans.add(task.id);
        else if (activeScans.delete(task.id)) scheduleReload();
      }
    },
  );
  onScopeDispose(() => {
    unsubscribeGenre();
    unsubscribeTasks();
  });

  const pin = (tag: GenreTag) => {
    if (!loaded.value.some((row) => row.tag === tag.tag)) pinned.value = tag;
  };
  const unpinUnless = (name: string | null) => {
    if (pinned.value && pinned.value.tag !== name) pinned.value = null;
  };

  return {
    tags,
    total,
    unusedAliases,
    inherited,
    loading,
    hasMore,
    load,
    showMore,
    pin,
    unpinUnless,
  };
};
