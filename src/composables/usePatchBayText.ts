import type { PatchBaySelection } from "@/composables/usePatchBayCables";
import { isRemovedTag, type FanOutGenre } from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";
import { computed, type Ref } from "vue";
import { useI18n } from "vue-i18n";

const GENRE_SEPARATOR = ", ";

interface TextSources {
  genreName: () => string;
  tags: Ref<GenreTag[]>;
  fanOut: Ref<FanOutGenre[]>;
  selection: Ref<PatchBaySelection | null>;
  plugCandidate: Ref<GenreTag | null>;
}

/** The sentences of the bay: what a tag does, and what the status line says. */
export const usePatchBayText = function ({
  genreName,
  tags,
  fanOut,
  selection,
  plugCandidate,
}: TextSources) {
  const { t } = useI18n();

  const tagSummary = function (tag: GenreTag): string {
    if (isRemovedTag(tag))
      return t("genre_manage.patchbay_tag_removed", { tag: tag.tag });
    if (!tag.genres.length)
      return t("genre_manage.patchbay_tag_ignored", { tag: tag.tag });
    const renamed = tag.genres.some((g) => g.via === "alias");
    return t(
      renamed
        ? "genre_manage.patchbay_tag_goes_renamed"
        : "genre_manage.patchbay_tag_goes",
      {
        tag: tag.tag,
        count: tag.count.toLocaleString(),
        genres: tag.genres.map((g) => g.name).join(GENRE_SEPARATOR),
      },
    );
  };

  const barText = computed(() => {
    const candidate = plugCandidate.value;
    if (candidate)
      return t("genre_manage.patchbay_plug_prompt", {
        tag: candidate.tag,
        count: candidate.count.toLocaleString(),
        where: candidate.genres.length
          ? t("genre_manage.patchbay_plug_now_in", {
              genres: candidate.genres.map((g) => g.name).join(GENRE_SEPARATOR),
            })
          : t("genre_manage.patchbay_plug_unmapped"),
        genre: genreName(),
      });
    const picked = selection.value;
    if (picked?.kind === "tag") {
      const tag = tags.value.find((row) => row.tag === picked.id);
      return tag ? tagSummary(tag) : t("genre_manage.patchbay_hint");
    }
    if (picked?.kind === "genre") {
      const entry = fanOut.value.find(
        (row) => String(row.genre.genre_id) === picked.id,
      );
      if (entry)
        return t("genre_manage.patchbay_genre_collects", {
          genre: entry.genre.name,
          tags: entry.tagNames.join(GENRE_SEPARATOR),
        });
    }
    return t("genre_manage.patchbay_hint");
  });

  return { tagSummary, barText };
};
