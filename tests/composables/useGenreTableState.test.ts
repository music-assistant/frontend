import { useGenreTableState } from "@/composables/useGenreTableState";
import { describe, expect, it } from "vitest";
import { ref } from "vue";

describe("useGenreTableState", () => {
  it("maps the sort string to the table state and back", () => {
    const sort = ref("-genre");
    const { sorting } = useGenreTableState(sort, ref(""));

    expect(sorting.value).toEqual([{ id: "genre", desc: true }]);
    sorting.value = [{ id: "items", desc: false }];
    expect(sort.value).toBe("items");
    sorting.value = [];
    expect(sort.value).toBe("");
  });

  it("maps the search text to the genre column filter and back", () => {
    const search = ref("");
    const { columnFilters } = useGenreTableState(ref(""), search);

    expect(columnFilters.value).toEqual([]);
    columnFilters.value = [{ id: "genre", value: "rock" }];
    expect(search.value).toBe("rock");
    columnFilters.value = [];
    expect(search.value).toBe("");
  });
});
