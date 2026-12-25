import type { ColumnFiltersState, SortingState } from "@tanstack/vue-table";
import { computed, type Ref } from "vue";

const SORT_DESC_PREFIX = "-";
const GENRE_COLUMN_ID = "genre";

/**
 * The table's sort and search state over two plain strings, "column" or
 * "-column" and the search text, so the parent can hold both in the URL.
 */
export const useGenreTableState = function (
  sort: Ref<string>,
  search: Ref<string>,
) {
  const sorting = computed<SortingState>({
    get: () =>
      sort.value
        ? [
            {
              id: sort.value.replace(SORT_DESC_PREFIX, ""),
              desc: sort.value.startsWith(SORT_DESC_PREFIX),
            },
          ]
        : [],
    set: (value) => {
      const [first] = value;
      sort.value = first
        ? `${first.desc ? SORT_DESC_PREFIX : ""}${first.id}`
        : "";
    },
  });
  const columnFilters = computed<ColumnFiltersState>({
    get: () =>
      search.value ? [{ id: GENRE_COLUMN_ID, value: search.value }] : [],
    set: (value) => {
      search.value =
        (value.find((f) => f.id === GENRE_COLUMN_ID)?.value as string) ?? "";
    },
  });

  return { sorting, columnFilters };
};
