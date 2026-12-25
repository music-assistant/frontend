import { api } from "@/plugins/api";
import type { Genre } from "@/plugins/api/interfaces";
import { ref } from "vue";

/** Full genres by id, loaded for their artwork only. */
export const useGenreThumbs = function (provider: () => string) {
  const genres = ref<Record<number, Genre | undefined>>({});

  const load = async function (ids: number[]) {
    const missing = ids.filter((id) => !(id in genres.value));
    // artwork is decoration: a genre that fails to load keeps its icon
    const results = await Promise.allSettled(
      missing.map((id) => api.getGenre(String(id), provider())),
    );
    results.forEach((result, index) => {
      genres.value[missing[index]] =
        result.status === "fulfilled" ? result.value : undefined;
    });
  };

  return { genres, load };
};
