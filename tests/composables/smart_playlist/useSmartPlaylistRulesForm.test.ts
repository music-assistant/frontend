import { useSmartPlaylistRulesForm } from "@/composables/smart-playlist/useSmartPlaylistRulesForm";
import type { SmartPlaylistRules } from "@/plugins/api/interfaces";
import { flushPromises, mount, enableAutoUnmount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, ref } from "vue";

vi.mock("@/plugins/api", () => ({
  default: { providers: {}, countSmartPlaylistTracks: vi.fn() },
}));

vi.mock("@vueuse/core", async () => ({
  ...(await vi.importActual<typeof import("@vueuse/core")>("@vueuse/core")),
  useDebounceFn: () => vi.fn(),
}));

vi.mock("@/composables/smart-playlist/useSmartPlaylistGenres", () => ({
  useSmartPlaylistGenres: () => ({
    genres: ref([]),
    genreOptions: ref([]),
  }),
}));

enableAutoUnmount(afterEach);

function createForm(initialRules?: SmartPlaylistRules) {
  let form!: ReturnType<typeof useSmartPlaylistRulesForm>;
  mount(
    defineComponent({
      setup() {
        form = useSmartPlaylistRulesForm({ initialRules }, vi.fn());
        return () => null;
      },
    }),
  );
  return form;
}

const baseRules: SmartPlaylistRules = {
  genre_ids: [],
  artist_ids: [],
  album_ids: [],
  favorites_only: false,
  logic: "AND",
  limit: 100,
};

describe("smart playlist favorite rules", () => {
  it("keeps older unrestricted rules unrestricted", async () => {
    const form = createForm(baseRules);
    await flushPromises();
    expect(form.rules.value).toEqual([]);
    expect(form.getFinalRules()).toMatchObject({
      favorites_only: false,
      exclude_favorites: false,
    });
    expect(form.hasChanges.value).toBe(false);
  });

  it.each([
    ["is", true, false],
    ["is_not", false, true],
  ] as const)(
    "loads and round-trips the %s favorite rule",
    async (operator, favorites_only, exclude_favorites) => {
      const form = createForm({
        ...baseRules,
        favorites_only,
        exclude_favorites,
        logic: "OR",
      });
      await flushPromises();
      expect(form.rules.value).toEqual([
        expect.objectContaining({ field: "favorite", operator }),
      ]);
      expect(form.getFinalRules()).toMatchObject({
        favorites_only,
        exclude_favorites,
        logic: "OR",
      });
      expect(form.hasChanges.value).toBe(false);
    },
  );

  it("switches between include and exclude without sending conflicting flags", () => {
    const form = createForm();
    form.addRule("favorite");
    expect(form.getFinalRules()).toMatchObject({
      favorites_only: true,
      exclude_favorites: false,
    });
    form.rules.value[0].operator = "is_not";
    expect(form.getFinalRules()).toMatchObject({
      favorites_only: false,
      exclude_favorites: true,
    });
    expect(form.availableFields.value).not.toContain("favorite");
    expect(form.validate()).toEqual([]);
    form.removeRule(form.rules.value[0].uid);
    expect(form.getFinalRules()).toMatchObject({
      favorites_only: false,
      exclude_favorites: false,
    });
  });

  it("allows favorite exclusion for seed playlists without enabling favorites-only", () => {
    const form = createForm();
    form.setMode("seed");
    expect(form.availableFields.value).toContain("favorite");
    form.addRule("favorite");
    expect(form.rules.value[0].operator).toBe("is_not");
    expect(form.getFinalRules()).toMatchObject({
      favorites_only: false,
      exclude_favorites: true,
    });
  });
});

describe("smart playlist rules the form has no control for", () => {
  it("keeps the stored limit, excluded tracks and popularity on save", async () => {
    const form = createForm({
      ...baseRules,
      limit: 37,
      excluded_track_uris: ["library://track/2"],
      min_popularity: 5,
      year_from: 1990,
    });
    await flushPromises();
    form.rules.value[0].yearTo = 2030;
    expect(form.getFinalRules()).toMatchObject({
      limit: 37,
      excluded_track_uris: ["library://track/2"],
      min_popularity: 5,
      year_to: 2030,
    });
  });

  it("uses the defaults for a new playlist", () => {
    const final = createForm().getFinalRules();
    expect(final).toMatchObject({ limit: 100, excluded_track_uris: [] });
    expect(final.min_popularity).toBeUndefined();
  });
});

describe("smart playlist metadata rules", () => {
  it("round-trips the stored metadata bounds through the form", async () => {
    const form = createForm({
      ...baseRules,
      min_rating: 4.5,
      min_play_count: 3,
      max_play_count: 20,
      bpm_min: 100,
      bpm_max: 140,
      musical_keys: ["8A", "11A"],
      min_energy: 7,
      favorited_within_value: 30,
      favorited_within_unit: "days",
    });
    await flushPromises();

    const fields = form.rules.value.map((r) => r.field).sort();
    expect(fields).toEqual(
      [
        "bpm",
        "energy",
        "favorited_within",
        "musical_key",
        "play_count",
        "rating",
      ].sort(),
    );
    expect(form.getFinalRules()).toMatchObject({
      min_rating: 4.5,
      min_play_count: 3,
      max_play_count: 20,
      bpm_min: 100,
      bpm_max: 140,
      musical_keys: ["8A", "11A"],
      min_energy: 7,
      favorited_within_value: 30,
      favorited_within_unit: "days",
    });
    expect(form.hasChanges.value).toBe(false);
    expect(form.validate()).toEqual([]);
  });

  it("builds metadata bounds from new rules and clears them on removal", () => {
    const form = createForm();
    form.addRule("rating");
    form.rules.value[0].minRating = 3.5;
    form.addRule("play_count");
    form.rules.value[1].minPlayCount = 1;
    form.rules.value[1].maxPlayCount = 0;
    form.addRule("favorited_within");
    form.rules.value[2].favoritedWithinValue = 7;
    form.rules.value[2].favoritedWithinUnit = "days";

    expect(form.getFinalRules()).toMatchObject({
      min_rating: 3.5,
      min_play_count: 1,
      max_play_count: 0,
      favorited_within_value: 7,
      favorited_within_unit: "days",
    });
    expect(form.availableFields.value).not.toContain("rating");
    expect(form.availableFields.value).not.toContain("play_count");
    expect(form.validate()).toEqual([]);

    form.removeRule(form.rules.value[0].uid);
    expect(form.getFinalRules().min_rating).toBeUndefined();
  });

  it("sends no favorited-within bound while the rule is incomplete", () => {
    const form = createForm();
    form.addRule("favorited_within");
    form.rules.value[0].favoritedWithinValue = 7;
    // no unit picked yet: the both-or-neither invariant drops the bound
    expect(form.getFinalRules().favorited_within_value).toBeUndefined();
    expect(form.getFinalRules().favorited_within_unit).toBeUndefined();
  });
});
