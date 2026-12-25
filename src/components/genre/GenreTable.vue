<template>
  <GenreDataTable
    v-model:filter="filter"
    v-model:content-type="contentType"
    v-model:search="search"
    v-model:sort="sort"
    :content-type-options="contentTypeOptions"
    :data="filteredGenreRows"
    :excluded-data="filteredExcludedRows"
    :loading="loading"
    :counts-loading="countsLoading"
    :filter-options="filterOptions"
    :pending-id="pendingId"
    :restore-pending-id="restorePendingId"
    @navigate="navigateToGenre"
    @navigate-library="navigateToLibraryByGenre"
    @exclude="askExclude"
    @restore="restoreGenre"
  />
  <ExcludeGenresDialog
    v-model:open="showExcludeDialog"
    :rows="rowsToExclude"
    :loading="excluding"
    @confirm="excludeGenres"
  />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";

import ExcludeGenresDialog from "@/components/genre/ExcludeGenresDialog.vue";
import GenreDataTable from "@/components/genre/GenreDataTable.vue";
import type {
  ExcludedGenreRow,
  GenreRow,
} from "@/components/genre/GenreDataTable.vue";
import { useQueryParam } from "@/composables/useQueryParam";
import { mappedAliases, scheduleGenreScan } from "@/helpers/genre";
import { getImageThumbForItem } from "@/helpers/utils";
import { api } from "@/plugins/api";
import type { EventMessage, Genre } from "@/plugins/api/interfaces";
import { EventType, ImageType, MediaType } from "@/plugins/api/interfaces";

interface Props {
  version?: number;
}

const props = defineProps<Props>();

const router = useRouter();
const { t } = useI18n();

const FILTER_DEFAULT = "all";
const filter = useQueryParam("show", FILTER_DEFAULT);
const search = useQueryParam("q");
const sort = useQueryParam("sort");

const filterOptions = [
  { value: "all", label: t("tooltip.show_all_genres") },
  { value: "non_empty", label: t("tooltip.hide_empty_genres") },
  { value: "default", label: t("tooltip.show_only_default_genres") },
];

const allGenres = ref<Genre[]>([]);
const globalExclusions = ref<Genre[]>([]);
const allMediaCounts = ref<Record<string, Record<string, number>> | null>(null);
const countsLoading = ref(false);
const loading = ref(false);
const pendingId = ref<string | null>(null);
const restorePendingId = ref<string | null>(null);

const activeGenreRows = computed<GenreRow[]>(() =>
  allGenres.value.map((genre) => ({
    id: genre.item_id,
    genre,
    displayName: genre.name,
    thumbSrc: getImageThumbForItem(genre, ImageType.THUMB, 40) ?? undefined,
    aliasCount: genre.genre_alias_count ?? mappedAliases(genre).length,
    trackCount:
      allMediaCounts.value === null
        ? null
        : (allMediaCounts.value[genre.item_id]?.track ?? 0),
    albumCount:
      allMediaCounts.value === null
        ? null
        : (allMediaCounts.value[genre.item_id]?.album ?? 0),
    artistCount:
      allMediaCounts.value === null
        ? null
        : (allMediaCounts.value[genre.item_id]?.artist ?? 0),
    playlistCount:
      allMediaCounts.value === null
        ? null
        : (allMediaCounts.value[genre.item_id]?.playlist ?? 0),
    podcastCount:
      allMediaCounts.value === null
        ? null
        : (allMediaCounts.value[genre.item_id]?.podcast ?? 0),
    audiobookCount:
      allMediaCounts.value === null
        ? null
        : (allMediaCounts.value[genre.item_id]?.audiobook ?? 0),
  })),
);

const excludedGenreRows = computed<ExcludedGenreRow[]>(() =>
  globalExclusions.value.map((genre) => ({
    id: genre.item_id,
    genre,
    displayName: genre.name,
    thumbSrc: getImageThumbForItem(genre, ImageType.THUMB, 40) ?? undefined,
  })),
);

// Filter rows by the selected taxonomy. Music genres carry no content_type
// (null); podcast/audiobook genres carry their media type. "all" shows everything.
const contentType = useQueryParam("type", FILTER_DEFAULT);

const contentTypeOptions = [
  { value: "all", label: t("genre_content_type.all") },
  { value: "music", label: t("genre_content_type.music") },
  { value: "podcast", label: t("genre_content_type.podcasts") },
  { value: "audiobook", label: t("genre_content_type.audiobooks") },
];

const matchesContentType = (genre: Genre): boolean => {
  switch (contentType.value) {
    case "music":
      return !genre.content_type;
    case "podcast":
      return genre.content_type === MediaType.PODCAST;
    case "audiobook":
      return genre.content_type === MediaType.AUDIOBOOK;
    default:
      return true;
  }
};

const filteredGenreRows = computed(() =>
  activeGenreRows.value.filter((r) => matchesContentType(r.genre)),
);
const filteredExcludedRows = computed(() =>
  excludedGenreRows.value.filter((r) => matchesContentType(r.genre)),
);

const loadData = async () => {
  loading.value = true;
  allMediaCounts.value = null;
  try {
    const hideEmpty =
      filter.value === "non_empty"
        ? true
        : filter.value === "default"
          ? null
          : false;
    [allGenres.value, globalExclusions.value] = await Promise.all([
      api.getLibraryGenres({ hide_empty: hideEmpty }),
      api.getGlobalGenreExclusions(),
    ]);
  } finally {
    loading.value = false;
  }
  loadCounts();
};

const loadCounts = async () => {
  if (allGenres.value.length === 0) return;
  countsLoading.value = true;
  try {
    allMediaCounts.value = await api.getGenreMediaCounts(
      allGenres.value.map((g) => g.item_id),
    );
  } catch {
    // the table shows without counts; the api client reports the error
  } finally {
    countsLoading.value = false;
  }
};

const navigateToGenre = (genre: Genre) => {
  router.push({
    name: "genre",
    params: { provider: genre.provider, itemId: genre.item_id },
  });
};

const navigateToLibraryByGenre = (genre: Genre, mediaType: string) => {
  router.push({
    name: `${mediaType}s`,
    query: { genre_ids: genre.item_id },
  });
};

const showExcludeDialog = ref(false);
const excluding = ref(false);
const rowsToExclude = ref<GenreRow[]>([]);

const askExclude = (itemIds: string[]) => {
  rowsToExclude.value = activeGenreRows.value.filter((row) =>
    itemIds.includes(row.id),
  );
  showExcludeDialog.value = rowsToExclude.value.length > 0;
};

const excludeGenres = async () => {
  excluding.value = true;
  try {
    for (const row of rowsToExclude.value) {
      pendingId.value = row.id;
      await api.removeGenreFromLibrary(row.id);
      allGenres.value = allGenres.value.filter((g) => g.item_id !== row.id);
      globalExclusions.value = [...globalExclusions.value, row.genre];
    }
    toast.success(
      t(
        "genre_manage.genres_excluded",
        { count: rowsToExclude.value.length },
        rowsToExclude.value.length,
      ),
    );
    showExcludeDialog.value = false;
  } finally {
    pendingId.value = null;
    excluding.value = false;
    scheduleGenreScan();
  }
};

const restoreGenre = async (exclusion: Genre) => {
  restorePendingId.value = exclusion.item_id;
  try {
    const restored = await api.removeGlobalGenreExclusion(exclusion.item_id);
    globalExclusions.value = globalExclusions.value.filter(
      (e) => e.item_id !== exclusion.item_id,
    );
    allGenres.value = [...allGenres.value, restored].sort((a, b) =>
      (a.sort_name ?? a.name).localeCompare(b.sort_name ?? b.name),
    );
    scheduleGenreScan();
  } finally {
    restorePendingId.value = null;
  }
};

let tableReloadTimer: ReturnType<typeof setTimeout> | null = null;
let unsub: (() => void) | null = null;

const scheduleTableReload = () => {
  if (tableReloadTimer) clearTimeout(tableReloadTimer);
  tableReloadTimer = setTimeout(async () => {
    tableReloadTimer = null;
    await loadData();
  }, 1500);
};

onMounted(() => {
  unsub = api.subscribe_multi(
    [
      EventType.MEDIA_ITEM_ADDED,
      EventType.MEDIA_ITEM_UPDATED,
      EventType.MEDIA_ITEM_DELETED,
    ],
    (evt: EventMessage) => {
      if (evt.object_id?.startsWith("library://genre")) scheduleTableReload();
    },
  );
});

onBeforeUnmount(() => {
  if (tableReloadTimer) clearTimeout(tableReloadTimer);
  unsub?.();
});

watch(filter, loadData);
watch(() => props.version, loadData, { immediate: true });
</script>
