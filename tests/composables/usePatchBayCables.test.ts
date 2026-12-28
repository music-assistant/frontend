import {
  usePatchBayCables,
  type PatchBaySelection,
} from "@/composables/usePatchBayCables";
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

function setup(selected: PatchBaySelection | null = null) {
  const selection = ref(selected);
  const jacks = ref({
    "tag:Heavy": { x: 0, y: 0 },
    "tag:Rock": { x: 0, y: 10 },
    in: { x: 100, y: 0 },
    "genre:2": { x: 200, y: 0 },
  });
  const tags = ref([
    genreTag({ tag: "Heavy", genres: [ROCK, METAL] }),
    genreTag({ tag: "Rock", genres: [ROCK] }),
    // no jack was measured for this one
    genreTag({ tag: "Unmeasured" }),
  ]);
  return {
    selection,
    ...usePatchBayCables({
      tags,
      selection,
      jacks,
      genreId: ref(1),
      vertical: ref(false),
    }),
  };
}

describe("usePatchBayCables", () => {
  it("splits cables to the genre from those to other genres, skipping unmeasured jacks", () => {
    const { mainCables, fanOutCables } = setup();

    expect(mainCables.value.map((c) => c.key)).toEqual(["Heavy:1", "Rock:1"]);
    expect(fanOutCables.value.map((c) => c.key)).toEqual(["Heavy:2"]);
  });

  it("labels a cable by whether the tag is renamed", () => {
    const { mainCables } = setup();

    expect(mainCables.value.map((c) => c.label)).toEqual([
      "genre_manage.patchbay_cable_renamed:1",
      "genre_manage.patchbay_cable_same:1",
    ]);
  });

  it("lights the picked tag and its genres and dims the rest", () => {
    const { hot, mainCables } = setup({ kind: "tag", id: "Heavy" });

    expect([...hot.value!.genres]).toEqual(["1", "2"]);
    expect(mainCables.value.map((c) => [c.selected, c.dim])).toEqual([
      [true, false],
      [false, true],
    ]);
  });

  it("lights the tags feeding a picked genre", () => {
    const { hot, selection } = setup({ kind: "genre", id: "2" });

    expect([...hot.value!.tags]).toEqual(["Heavy"]);
    selection.value = null;
    expect(hot.value).toBeNull();
  });

  it("marks the cable to this genre as removed, not those to other genres", () => {
    const { mainCables, fanOutCables } = usePatchBayCables({
      tags: ref([
        genreTag({
          tag: "Heavy",
          excluded: { track: 0, album: 0, artist: 1 },
          genres: [ROCK, METAL],
        }),
      ]),
      selection: ref(null),
      jacks: ref({
        "tag:Heavy": { x: 0, y: 0 },
        in: { x: 100, y: 0 },
        "genre:2": { x: 200, y: 0 },
      }),
      genreId: ref(1),
      vertical: ref(false),
    });

    expect(mainCables.value[0]).toMatchObject({
      removed: true,
      label: "genre_manage.patchbay_cable_removed",
    });
    expect(fanOutCables.value[0].removed).toBe(false);
  });

  it("takes excluded items off the cable to this genre only", () => {
    const { mainCables, fanOutCables } = usePatchBayCables({
      tags: ref([
        genreTag({
          tag: "Heavy",
          count: 50,
          excluded: { track: 0, album: 0, artist: 20 },
          genres: [ROCK, METAL],
        }),
      ]),
      selection: ref(null),
      jacks: ref({
        "tag:Heavy": { x: 0, y: 0 },
        in: { x: 100, y: 0 },
        "genre:2": { x: 200, y: 0 },
      }),
      genreId: ref(1),
      vertical: ref(false),
    });

    expect(mainCables.value[0].label).toBe(
      "genre_manage.patchbay_cable_renamed:30",
    );
    expect(fanOutCables.value[0].label).toBe(
      "genre_manage.patchbay_cable_renamed:50",
    );
    expect(mainCables.value[0].width).toBeLessThan(fanOutCables.value[0].width);
  });
});
