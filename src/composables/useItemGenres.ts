import { findGenreSource, genreSourceText } from "@/helpers/genre_sources";
import { api } from "@/plugins/api";
import type {
  Genre,
  GenreSource,
  MediaItemType,
} from "@/plugins/api/interfaces";
import { watch, ref } from "vue";

/** The genres of a media item and, for a library item, why it carries each. */
export const useItemGenres = function (item: () => MediaItemType) {
  const genres = ref<Genre[]>([]);
  const sources = ref<GenreSource[]>([]);

  const load = async function () {
    const current = item();
    const [loadedGenres, loadedSources] = await Promise.all([
      api
        .getGenresForMediaItem(current.media_type, current.item_id)
        .catch(() => [] as Genre[]),
      current.provider === "library"
        ? api
            .getGenreSourcesForMediaItem(current.media_type, current.item_id)
            .catch(() => [] as GenreSource[])
        : Promise.resolve([] as GenreSource[]),
    ]);
    // a slower response for a previous item must not replace the current one
    if (item().uri !== current.uri) return;
    genres.value = loadedGenres;
    sources.value = loadedSources;
  };

  watch(item, load, { immediate: true });

  const sourceText = (genre: Genre) =>
    genreSourceText(findGenreSource(sources.value, genre), item().media_type);

  return { genres, sources, load, sourceText };
};
