import {
  usePatchBayCables,
  type PatchBaySelection,
} from "@/composables/usePatchBayCables";
import { tagColour } from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { genreTag, genreTagGenre } from "../fixtures/genreTag";

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({
    t: (key: string, params?: { count?: string }) =>
      params?.count ? `${key}:${params.count}` : key,
  }),
}));

const ROCK = genreTagGenre();
const METAL = genreTagGenre({ genre_id: 2, name: "Metal" });
const NEUTRAL = "rgb(var(--v-theme-on-surface))";
const TAGS = [
  genreTag({ tag: "Heavy", genres: [ROCK, METAL] }),
  genreTag({ tag: "Rock", genres: [ROCK] }),
  // no jack was measured for this one
  genreTag({ tag: "Unmeasured" }),
];

function setup({
  selected = null,
  tags = TAGS,
  hidden = 0,
}: {
  selected?: PatchBaySelection | null;
  tags?: GenreTag[];
  hidden?: number;
} = {}) {
  const selection = ref(selected);
  const hovered = ref<string | null>(null);
  const jacks = ref({
    "tag:Heavy": { x: 0, y: 0 },
    "tag:Rock": { x: 0, y: 10 },
    overflow: { x: 0, y: 20 },
    in: { x: 100, y: 0 },
    "genre:2": { x: 200, y: 0 },
  });
  return {
    selection,
    hovered,
    ...usePatchBayCables({
      tags: ref(tags),
      selection,
      jacks,
      genreId: ref(1),
      vertical: ref(false),
      hovered,
      hiddenCount: ref(hidden),
    }),
  };
}

describe("usePatchBayCables", () => {
  it("draws cables to the genre only, in grey, skipping unmeasured jacks", () => {
    const { mainCables, fanOutCables } = setup();

    expect(mainCables.value.map((c) => c.key)).toEqual(["Heavy:1", "Rock:1"]);
    expect(mainCables.value.map((c) => c.colour)).toEqual([NEUTRAL, NEUTRAL]);
    expect(fanOutCables.value).toEqual([]);
  });

  it("colours a hovered cable and draws where else it goes", () => {
    const { hovered, mainCables, fanOutCables } = setup();

    hovered.value = "Heavy";

    expect(mainCables.value.map((c) => c.colour)).toEqual([
      tagColour(0),
      NEUTRAL,
    ]);
    expect(fanOutCables.value.map((c) => [c.key, c.colour])).toEqual([
      ["Heavy:2", tagColour(0)],
    ]);
  });

  it("labels a cable by whether the tag is renamed", () => {
    const { mainCables } = setup();

    expect(mainCables.value.map((c) => c.label)).toEqual([
      "genre_manage.patchbay_cable_renamed:1",
      "genre_manage.patchbay_cable_same:1",
    ]);
  });

  it("lights and colours the picked tag and dims the rest", () => {
    const { hot, mainCables, fanOutCables } = setup({
      selected: { kind: "tag", id: "Heavy" },
    });

    expect([...hot.value!.genres]).toEqual(["1", "2"]);
    expect(mainCables.value.map((c) => [c.selected, c.dim, c.colour])).toEqual([
      [true, false, tagColour(0)],
      [false, true, NEUTRAL],
    ]);
    expect(fanOutCables.value.map((c) => c.key)).toEqual(["Heavy:2"]);
  });

  it("lights the tags feeding a picked genre", () => {
    const { hot, selection, fanOutCables } = setup({
      selected: { kind: "genre", id: "2" },
    });

    expect([...hot.value!.tags]).toEqual(["Heavy"]);
    expect(fanOutCables.value.map((c) => c.key)).toEqual(["Heavy:2"]);
    selection.value = null;
    expect(hot.value).toBeNull();
  });

  it("adds one neutral cable for the folded source genres", () => {
    const { mainCables } = setup({ hidden: 12 });

    expect(mainCables.value.at(-1)).toMatchObject({
      key: "overflow",
      tag: null,
      width: 5,
      colour: NEUTRAL,
    });
  });

  it("marks the cable to this genre as removed, not those to other genres", () => {
    const { hovered, mainCables, fanOutCables } = setup({
      tags: [
        genreTag({
          tag: "Heavy",
          excluded: { track: 0, album: 0, artist: 1 },
          genres: [ROCK, METAL],
        }),
      ],
    });
    hovered.value = "Heavy";

    expect(mainCables.value[0]).toMatchObject({
      removed: true,
      label: "genre_manage.patchbay_cable_removed",
    });
    expect(fanOutCables.value[0].removed).toBe(false);
  });

  it("takes excluded items off the cable to this genre only", () => {
    const { hovered, mainCables, fanOutCables } = setup({
      tags: [
        genreTag({
          tag: "Heavy",
          count: 50,
          excluded: { track: 0, album: 0, artist: 20 },
          genres: [ROCK, METAL],
        }),
      ],
    });
    hovered.value = "Heavy";

    expect(mainCables.value[0].label).toBe(
      "genre_manage.patchbay_cable_renamed:30",
    );
    expect(fanOutCables.value[0].label).toBe(
      "genre_manage.patchbay_cable_renamed:50",
    );
    expect(mainCables.value[0].width).toBeLessThan(fanOutCables.value[0].width);
  });
});
