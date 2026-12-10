import { api } from "@/plugins/api";
import { Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { onMounted, ref } from "vue";

export const MUSIC_CORE_DOMAIN = "music";
const GENRE_TAGS_AS_IS_KEY = "use_genre_tags_as_is";

/**
 * Whether the server uses genre tags as they are, which turns off aliases,
 * merging genres and restoring missing default genres. False without the scope
 * to read core config.
 */
export const readGenreTagsAsIs = async function (): Promise<boolean> {
  if (!authManager.hasScope(Scope.CONFIG_CORE_READ)) return false;
  return (
    (await api.getCoreConfigValue(MUSIC_CORE_DOMAIN, GENRE_TAGS_AS_IS_KEY)) ===
    true
  );
};

/** Null until the setting is read, so gated actions don't flash in and out. */
export function useGenreTagsAsIs() {
  const genreTagsAsIs = ref<boolean | null>(null);
  onMounted(async () => {
    genreTagsAsIs.value = await readGenreTagsAsIs();
  });
  return genreTagsAsIs;
}
