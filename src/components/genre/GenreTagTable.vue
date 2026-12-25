<template>
  <div class="flex flex-col">
    <div
      class="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-3 max-md:px-3"
    >
      <SearchInput
        v-model="search"
        :placeholder="$t('search')"
        :aria-label="$t('search')"
        clearable
        class="w-full sm:max-w-xs"
      />
      <div class="flex items-center gap-2">
        <template v-if="selectedTags.length">
          <Button
            v-if="!tagsAsIs"
            variant="outline"
            size="sm"
            @click="askMap(selectedTags)"
          >
            {{ $t("genre_manage.tag_map_to") }}
          </Button>
          <Button variant="outline" size="sm" @click="ignoreTags(selectedTags)">
            {{ $t("genre_manage.tag_ignore") }}
          </Button>
        </template>
        <NativeSelect
          v-model="orderBy"
          :aria-label="$t('genre_manage.sort_by')"
        >
          <option
            v-for="opt in orderOptions"
            :key="opt.value"
            :value="opt.value"
          >
            {{ opt.label }}
          </option>
        </NativeSelect>
      </div>
    </div>

    <div class="relative">
      <div
        v-if="loading"
        class="absolute inset-0 z-10 flex items-center justify-center bg-background/60"
      >
        <Spinner class="size-5" />
      </div>
      <Table>
        <TableHeader class="bg-muted">
          <TableRow>
            <TableHead class="w-10 pl-6">
              <Checkbox
                :model-value="allSelected"
                :aria-label="$t('select_all')"
                @update:model-value="toggleAll"
              />
            </TableHead>
            <TableHead>{{ $t("genre_manage.col_tag") }}</TableHead>
            <TableHead class="text-center">
              {{ $t("genre_manage.col_items") }}
            </TableHead>
            <TableHead>{{ $t("genre_manage.col_resolves_to") }}</TableHead>
            <TableHead>{{ $t("genre_manage.col_status") }}</TableHead>
            <TableHead class="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="row in rows" :key="row.tag">
            <TableCell class="pl-6">
              <Checkbox
                :model-value="selected.has(row.tag)"
                :aria-label="$t('genre_manage.select_tag', [row.tag])"
                @update:model-value="toggleRow(row.tag)"
              />
            </TableCell>
            <TableCell class="font-medium [overflow-wrap:anywhere]">
              {{ row.tag }}
            </TableCell>
            <TableCell class="text-center tabular-nums">
              <Tooltip>
                <TooltipTrigger as-child>
                  <span>{{ row.count.toLocaleString() }}</span>
                </TooltipTrigger>
                <TooltipContent>{{
                  formatMediaCounts(row.counts)
                }}</TooltipContent>
              </Tooltip>
            </TableCell>
            <TableCell>
              <div class="flex flex-wrap gap-1.5">
                <RouterLink
                  v-for="genre in row.genres"
                  :key="genre.genre_id"
                  :to="genreRoute(genre.genre_id)"
                >
                  <Badge variant="outline" class="hover:bg-accent">
                    {{ genre.name }}
                    <span class="text-muted-foreground">
                      {{ $t(`genre_manage.via_${genre.via}`) }}
                    </span>
                  </Badge>
                </RouterLink>
                <span v-if="!row.genres.length" class="text-muted-foreground">
                  —
                </span>
              </div>
            </TableCell>
            <TableCell>
              <Badge :variant="STATUS_VARIANTS[row.status]">
                {{ $t(`genre_manage.status_${row.status}`) }}
              </Badge>
            </TableCell>
            <TableCell>
              <DropdownMenu>
                <DropdownMenuTrigger as-child>
                  <Button variant="ghost" class="size-8 p-0">
                    <span class="sr-only">{{ $t("more_options") }}</span>
                    <MoreVertical class="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem v-if="!tagsAsIs" @click="askMap([row.tag])">
                    {{ $t("genre_manage.tag_map_to") }}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    v-if="!tagsAsIs && aliasGenre(row)"
                    @click="makeOwnGenre(row)"
                  >
                    {{ $t("genre_manage.tag_make_own_genre") }}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    v-if="row.status === 'excluded'"
                    @click="unignoreTag(row.tag)"
                  >
                    {{ $t("genre_manage.tag_stop_ignoring") }}
                  </DropdownMenuItem>
                  <DropdownMenuItem v-else @click="ignoreTags([row.tag])">
                    {{ $t("genre_manage.tag_ignore") }}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </TableCell>
          </TableRow>
          <TableRow v-if="!loading && !rows.length">
            <TableCell colspan="6" class="h-24 text-center">
              {{ $t("no_content") }}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>

    <TablePagination
      v-if="totalPages > 1"
      :info="$t('genre_manage.tags_total', [total])"
      :page="page"
      :total-pages="totalPages"
      :has-next-page="page < totalPages"
      @prev="page--"
      @next="page++"
    />

    <MapTagDialog
      v-model:open="showMapDialog"
      :tags="tagsToMap"
      :initial-genre-ids="initialGenreIds"
      :loading="mapping"
      @confirm="mapTags"
    />
  </div>
</template>

<script setup lang="ts">
import { MoreVertical } from "@lucide/vue";
import { useDebounceFn } from "@vueuse/core";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";
import { toast } from "vue-sonner";

import MapTagDialog from "@/components/genre/MapTagDialog.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NativeSelect } from "@/components/ui/native-select";
import { SearchInput } from "@/components/ui/search-input";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useGenreTagsAsIs } from "@/composables/useGenreTagsAsIs";
import { formatMediaCounts } from "@/helpers/genre_sources";
import { isGenreName } from "@/helpers/genre_patchbay";
import { api } from "@/plugins/api";
import type {
  GenreTag,
  GenreTagOrder,
  GenreTagStatus,
} from "@/plugins/api/interfaces";

const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;
const GENRE_PROVIDER = "library";

const STATUS_VARIANTS: Record<
  GenreTagStatus,
  "secondary" | "outline" | "warning"
> = {
  mapped: "secondary",
  excluded: "outline",
  unresolved: "warning",
};

const { t } = useI18n();
const tagsAsIs = useGenreTagsAsIs();

const rows = ref<GenreTag[]>([]);
const total = ref(0);
const loading = ref(false);
const search = ref("");
const orderBy = ref<GenreTagOrder>("count");
const page = ref(1);
const selected = ref(new Set<string>());

const orderOptions = [
  { value: "count", label: t("genre_manage.sort_count") },
  { value: "name", label: t("genre_manage.sort_name") },
];

const totalPages = computed(() =>
  Math.max(1, Math.ceil(total.value / PAGE_SIZE)),
);
const selectedTags = computed(() => [...selected.value]);
const allSelected = computed(
  () =>
    rows.value.length > 0 && rows.value.every((r) => selected.value.has(r.tag)),
);

let loadId = 0;
const load = async () => {
  const id = ++loadId;
  loading.value = true;
  try {
    const result = await api.getGenreTags({
      search: search.value.trim() || null,
      order_by: orderBy.value,
      limit: PAGE_SIZE,
      offset: (page.value - 1) * PAGE_SIZE,
    });
    // a slower answer to an earlier query must not replace the latest one
    if (id !== loadId) return;
    rows.value = result.items;
    total.value = result.total;
  } catch {
    if (id === loadId) toast.error(t("genre_manage.tags_load_failed"));
  } finally {
    if (id === loadId) loading.value = false;
  }
};

const reload = async () => {
  selected.value = new Set();
  await load();
};

const debouncedSearch = useDebounceFn(() => {
  page.value = 1;
  void reload();
}, SEARCH_DEBOUNCE_MS);

watch(search, debouncedSearch);
watch(orderBy, () => {
  page.value = 1;
  void reload();
});
watch(page, () => void reload());
onMounted(load);

const toggleRow = (tag: string) => {
  const next = new Set(selected.value);
  if (!next.delete(tag)) next.add(tag);
  selected.value = next;
};
const toggleAll = (value: boolean | "indeterminate") => {
  selected.value = new Set(value === true ? rows.value.map((r) => r.tag) : []);
};

const genreRoute = (genreId: number) => ({
  name: "genre",
  params: { provider: GENRE_PROVIDER, itemId: String(genreId) },
});

const aliasGenre = (row: GenreTag) =>
  row.genres.find((genre) => genre.via === "alias");

const showMapDialog = ref(false);
const mapping = ref(false);
const tagsToMap = ref<string[]>([]);
const initialGenreIds = ref<string[]>([]);

const askMap = (tags: string[]) => {
  tagsToMap.value = tags;
  // a single tag starts from what it resolves to now
  initialGenreIds.value =
    tags.length === 1
      ? (rows.value
          .find((row) => row.tag === tags[0])
          ?.genres.map((genre) => String(genre.genre_id)) ?? [])
      : [];
  showMapDialog.value = true;
};

const mapTags = async (genreIds: string[]) => {
  const genreName = rows.value.find(
    (row) => tagsToMap.value.includes(row.tag) && isGenreName(row),
  );
  if (genreName) {
    toast.error(t("genre_manage.map_tag_is_genre", { tag: genreName.tag }));
    return;
  }
  mapping.value = true;
  try {
    for (const tag of tagsToMap.value) {
      await api.mapGenreTag(tag, genreIds.map(Number));
    }
    showMapDialog.value = false;
    toast.success(t("genre_manage.tag_mapped"));
    await reload();
  } catch {
    toast.error(t("genre_manage.tag_map_failed"));
  } finally {
    mapping.value = false;
  }
};

const makeOwnGenre = async (row: GenreTag) => {
  const genre = aliasGenre(row);
  if (!genre) return;
  try {
    await api.promoteGenreAlias(String(genre.genre_id), row.tag);
    toast.success(t("promote_alias_successfully"));
    await reload();
  } catch {
    toast.error(t("promote_alias_failed"));
  }
};

const ignoreTags = async (tags: string[]) => {
  try {
    for (const tag of tags) await api.ignoreGenreTag(tag);
    toast.success(t("genre_manage.tag_ignored"));
    await reload();
  } catch {
    toast.error(t("genre_manage.tag_ignore_failed"));
  }
};

const unignoreTag = async (tag: string) => {
  try {
    await api.tagToOwnGenre(tag);
    toast.success(t("genre_manage.tag_unignored"));
    await reload();
  } catch {
    toast.error(t("genre_manage.tag_ignore_failed"));
  }
};
</script>
