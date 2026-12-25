import type { PatchBaySelection } from "@/composables/usePatchBayCables";
import { usePatchBayText } from "@/composables/usePatchBayText";
import { fanOutGenres } from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";
import { describe, expect, it, vi } from "vitest";
import { computed, ref } from "vue";
import { genreTag, genreTagGenre } from "../fixtures/genreTag";

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

const METAL = genreTagGenre({ genre_id: 2, name: "Metal" });

function setup() {
  const tags = ref([
    genreTag({ tag: "Heavy", genres: [genreTagGenre(), METAL] }),
    genreTag({ tag: "Noise", genres: [] }),
  ]);
  const selection = ref<PatchBaySelection | null>(null);
  const plugCandidate = ref<GenreTag | null>(null);
  const text = usePatchBayText({
    genreName: () => "Rock",
    tags,
    fanOut: computed(() => fanOutGenres(tags.value, 1)),
    selection,
    plugCandidate,
  });
  return { tags, selection, plugCandidate, ...text };
}

describe("usePatchBayText", () => {
  it("says what a tag does: ignored, renamed or kept", () => {
    const { tagSummary } = setup();

    expect(tagSummary(genreTag({ genres: [] }))).toBe(
      "genre_manage.patchbay_tag_ignored",
    );
    expect(tagSummary(genreTag())).toBe(
      "genre_manage.patchbay_tag_goes_renamed",
    );
    expect(
      tagSummary(genreTag({ genres: [genreTagGenre({ via: "name" })] })),
    ).toBe("genre_manage.patchbay_tag_goes");
  });

  it("follows the selection and puts a plug candidate first", () => {
    const { barText, selection, plugCandidate } = setup();
    expect(barText.value).toBe("genre_manage.patchbay_hint");

    selection.value = { kind: "tag", id: "Noise" };
    expect(barText.value).toBe("genre_manage.patchbay_tag_ignored");

    selection.value = { kind: "genre", id: "2" };
    expect(barText.value).toBe("genre_manage.patchbay_genre_collects");

    plugCandidate.value = genreTag();
    expect(barText.value).toBe("genre_manage.patchbay_plug_prompt");
  });

  it("falls back to the hint when the selection is gone", () => {
    const { barText, selection } = setup();

    selection.value = { kind: "tag", id: "Removed" };

    expect(barText.value).toBe("genre_manage.patchbay_hint");
  });
});
