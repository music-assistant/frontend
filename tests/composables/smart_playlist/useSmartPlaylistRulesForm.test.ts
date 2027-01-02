import {
  useSmartPlaylistRulesForm,
  type SmartPlaylistRulesFormInit,
} from "@/composables/smart-playlist/useSmartPlaylistRulesForm";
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

function createForm(
  initialRules?: SmartPlaylistRules,
  init: Omit<SmartPlaylistRulesFormInit, "initialRules"> = {},
) {
  let form!: ReturnType<typeof useSmartPlaylistRulesForm>;
  mount(
    defineComponent({
      setup() {
        form = useSmartPlaylistRulesForm({ initialRules, ...init }, vi.fn());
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

describe("smart playlist playlist rules", () => {
  const playlistRules: SmartPlaylistRules = {
    ...baseRules,
    included_playlist_uris: ["library://playlist/3", "library://playlist/5"],
    excluded_playlist_uris: ["library://playlist/8"],
  };

  const playlistRows = (form: ReturnType<typeof createForm>) =>
    form.rules.value
      .filter((r) => r.field === "playlist")
      .map(({ operator, values }) => ({ operator, values }));

  async function saveAndReopen(form: ReturnType<typeof createForm>) {
    const reopened = createForm(form.getFinalRules());
    await flushPromises();
    return reopened;
  }

  it("keeps included and excluded playlists and their names through save and reopen", async () => {
    const form = createForm({
      ...playlistRules,
      included_playlist_names: {
        "library://playlist/3": "Road trip",
        "library://playlist/5": "Focus",
      },
      excluded_playlist_names: { "library://playlist/8": "Christmas" },
    });
    await flushPromises();
    const expectedRows = [
      {
        operator: "is",
        values: [
          { id: 3, name: "Road trip" },
          { id: 5, name: "Focus" },
        ],
      },
      { operator: "is_not", values: [{ id: 8, name: "Christmas" }] },
    ];
    expect(playlistRows(form)).toEqual(expectedRows);
    expect(form.hasChanges.value).toBe(false);

    const reopened = await saveAndReopen(form);
    expect(playlistRows(reopened)).toEqual(expectedRows);
    expect(reopened.getFinalRules()).toMatchObject({
      included_playlist_uris: ["library://playlist/3", "library://playlist/5"],
      excluded_playlist_uris: ["library://playlist/8"],
      included_playlist_names: {
        "library://playlist/3": "Road trip",
        "library://playlist/5": "Focus",
      },
      excluded_playlist_names: { "library://playlist/8": "Christmas" },
    });
  });

  it("names playlists by id when the rules carry no names, and keeps the URIs", async () => {
    const form = createForm(playlistRules);
    await flushPromises();
    expect(playlistRows(form)).toEqual([
      {
        operator: "is",
        values: [
          { id: 3, name: "3" },
          { id: 5, name: "5" },
        ],
      },
      { operator: "is_not", values: [{ id: 8, name: "8" }] },
    ]);

    const reopened = await saveAndReopen(form);
    expect(reopened.getFinalRules()).toMatchObject({
      included_playlist_uris: ["library://playlist/3", "library://playlist/5"],
      excluded_playlist_uris: ["library://playlist/8"],
    });
  });

  it("rejects more than 10 included and excluded playlists together, like the server", () => {
    const form = createForm();
    form.addRule("playlist");
    form.addRule("playlist");
    const [include, exclude] = form.rules.value;
    exclude.operator = "is_not";
    include.values = [1, 2, 3, 4, 5, 6].map((id) => ({ id, name: `${id}` }));
    exclude.values = [7, 8, 9, 10].map((id) => ({ id, name: `${id}` }));
    expect(form.validate()).toEqual([]);

    // a playlist repeated in a second row of the same operator is sent once
    form.addRule("playlist");
    form.rules.value[2].values = [{ id: 1, name: "1" }];
    expect(form.validate()).toEqual([]);
    form.removeRule(form.rules.value[2].uid);

    exclude.values.push({ id: 11, name: "11" });
    expect(form.validate()).toEqual([
      "A smart playlist accepts up to 10 playlists in its rules.",
    ]);
    expect([...form.invalidRuleUids.value]).toEqual([include.uid, exclude.uid]);
  });

  it("takes the names of the loaded playlist items over the stored names", async () => {
    const form = createForm(
      {
        ...playlistRules,
        included_playlist_names: { "library://playlist/3": "Old name" },
      },
      {
        initialPlaylistItems: [
          { id: 3, name: "Road trip" },
          { id: 5, name: "Focus" },
        ],
        initialExcludedPlaylistItems: [{ id: 8, name: "Christmas" }],
      },
    );
    await flushPromises();

    const reopened = await saveAndReopen(form);
    expect(reopened.getFinalRules()).toMatchObject({
      included_playlist_uris: ["library://playlist/3", "library://playlist/5"],
      excluded_playlist_uris: ["library://playlist/8"],
      included_playlist_names: {
        "library://playlist/3": "Road trip",
        "library://playlist/5": "Focus",
      },
      excluded_playlist_names: { "library://playlist/8": "Christmas" },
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
