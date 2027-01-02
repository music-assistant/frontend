import { useSmartPlaylistRulesForm } from "@/composables/smart-playlist/useSmartPlaylistRulesForm";
import SmartPlaylistRulesForm from "@/components/smart_playlist/SmartPlaylistRulesForm.vue";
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
  initialSourcePlaylistDynamics?: Record<string, boolean>,
  initialSourceMode?: boolean,
) {
  let form!: ReturnType<typeof useSmartPlaylistRulesForm>;
  mount(
    defineComponent({
      setup() {
        form = useSmartPlaylistRulesForm(
          { initialRules, initialSourcePlaylistDynamics, initialSourceMode },
          vi.fn(),
        );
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

describe("selected smart playlist sources", () => {
  it("clears the source validation indicator when a folder is added", async () => {
    const wrapper = mount(SmartPlaylistRulesForm, {
      props: { initialRules: baseRules, initialSourceMode: true },
      global: {
        stubs: {
          SmartPlaylistItemsSection: true,
          SmartPlaylistRulesList: true,
          SmartPlaylistTypeSelector: true,
        },
      },
    });
    await flushPromises();
    expect(wrapper.vm.validate()).toHaveLength(1);
    await flushPromises();
    const section = wrapper.findComponent({
      name: "SmartPlaylistItemsSection",
    });
    expect(section.props("invalid")).toBe(true);
    section.vm.$emit("add-folder", { id: 1, name: "Music" });
    await flushPromises();
    expect(section.props("invalid")).toBe(false);
  });

  it("keeps source mode when no selected sources are visible", async () => {
    const form = createForm(baseRules, undefined, true);
    await flushPromises();
    expect(form.mode.value).toBe("sources");
    expect(form.validate()).toContain(
      "Choose at least one track, album, playlist or folder.",
    );
  });

  it("round-trips a folder-only source and validates it", async () => {
    const form = createForm({
      ...baseRules,
      source_folder_paths: ["filesystem_local--one://Books"],
      preserve_source_order: true,
    });
    await flushPromises();
    expect(form.mode.value).toBe("sources");
    expect(form.validate()).toEqual([]);
    expect(form.getFinalRules()).toMatchObject({
      source_folder_paths: ["filesystem_local--one://Books"],
      preserve_source_order: true,
    });
    expect(form.hasChanges.value).toBe(false);
    form.sourceFolders.value = [];
    expect(form.validate()).not.toEqual([]);
  });

  it("round-trips ordered sources and keeps the flag out of other modes", async () => {
    const form = createForm({
      ...baseRules,
      source_uris: ["library://track/1", "service://album/2"],
      preserve_source_order: true,
    });
    await flushPromises();
    expect(form.preserveSourceOrder.value).toBe(true);
    expect(form.getFinalRules()).toMatchObject({
      source_uris: ["library://track/1", "service://album/2"],
      preserve_source_order: true,
    });
    expect(form.hasChanges.value).toBe(false);
    form.preserveSourceOrder.value = false;
    expect(form.hasChanges.value).toBe(true);
    expect(form.getFinalRules().preserve_source_order).toBe(false);
    form.setMode("library");
    expect(form.getFinalRules().preserve_source_order).toBeUndefined();
  });

  it("rejects a known dynamic source when order preservation is enabled", () => {
    const form = createForm();
    form.setMode("sources");
    form.sourceItems.addSeed({
      uri: "library://playlist/1",
      kind: "playlist",
      name: "Dynamic",
      isDynamic: true,
    });

    expect(form.validate()).toEqual([]);
    form.preserveSourceOrder.value = true;
    expect(form.validate()).toHaveLength(1);
    expect(form.seedInvalid.value).toBe(true);
    form.sourceItems.removeSeed("library://playlist/1");
    form.sourceItems.addSeed({
      uri: "library://track/2",
      kind: "track",
      name: "Track",
    });
    expect(form.validate()).toEqual([]);
  });

  it("validates a restored dynamic playlist before enabling source order", async () => {
    const uri = "library://playlist/1";
    const form = createForm(
      { ...baseRules, source_uris: [uri] },
      { [uri]: true },
    );
    await flushPromises();
    expect(form.validate()).toEqual([]);
    form.preserveSourceOrder.value = true;
    expect(form.validate()).toHaveLength(1);
    expect(form.seedInvalid.value).toBe(true);
  });

  it("allows removing an unavailable playlist before saving ordered sources", async () => {
    const uri = "library://playlist/1";
    const form = createForm({
      ...baseRules,
      source_uris: [uri, "library://track/2"],
      preserve_source_order: true,
    });
    await flushPromises();
    expect(form.sourceItems.seeds.value).toEqual([
      expect.objectContaining({
        uri,
        kind: "playlist",
        subtitle: "Unavailable",
      }),
      expect.objectContaining({ uri: "library://track/2", kind: "track" }),
    ]);
    expect(form.validate()).toHaveLength(1);
    form.preserveSourceOrder.value = false;
    expect(form.validate()).toEqual([]);
    form.preserveSourceOrder.value = true;
    form.sourceItems.removeSeed(uri);
    expect(form.validate()).toEqual([]);
    expect(form.getFinalRules().source_uris).toEqual(["library://track/2"]);
  });

  it("uses library filters without requiring a similar-tracks provider", () => {
    const form = createForm();
    form.setMode("sources");
    expect(form.validate()).toHaveLength(1);
    form.sourceItems.addSeed({
      uri: "service--one://playlist/123",
      kind: "playlist",
      name: "Mix",
    });
    form.addRule("favorite");
    expect(form.availableFields.value).toContain("artist");
    expect(form.getFinalRules()).toMatchObject({
      source_uris: ["service--one://playlist/123"],
      source_names: { "service--one://playlist/123": "Mix" },
      favorites_only: true,
    });
    expect(form.validate()).toEqual([]);
    form.setMode("library");
    expect(form.getFinalRules().source_uris).toBeUndefined();
    form.setMode("sources");
    expect(form.getFinalRules().source_uris).toEqual([
      "service--one://playlist/123",
    ]);
  });

  it("saves the artist with selected tracks and albums", () => {
    const form = createForm();
    form.setMode("sources");
    form.sourceItems.addSeed({
      uri: "library://track/1",
      kind: "track",
      name: "Intro",
      subtitle: "Artist",
    });
    form.sourceItems.addSeed({
      uri: "library://album/2",
      kind: "album",
      name: "Live",
      subtitle: "Band",
    });
    form.sourceItems.addSeed({
      uri: "library://playlist/3",
      kind: "playlist",
      name: "Mix",
      subtitle: "Unavailable",
    });
    expect(form.getFinalRules().source_names).toEqual({
      "library://track/1": "Intro – Artist",
      "library://album/2": "Live – Band",
      "library://playlist/3": "Mix",
    });
  });

  it("restores selected sources without resolving every item again", async () => {
    const form = createForm({
      ...baseRules,
      source_uris: ["service--one://album/123"],
      source_names: { "service--one://album/123": "Album" },
    });
    await flushPromises();
    expect(form.mode.value).toBe("sources");
    expect(form.sourceItems.seeds.value).toEqual([
      { uri: "service--one://album/123", kind: "album", name: "Album" },
    ]);
    expect(form.hasChanges.value).toBe(false);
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
