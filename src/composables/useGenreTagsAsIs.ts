import { api, ConnectionLostError } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { onMounted, ref } from "vue";

const MUSIC_CORE_DOMAIN = "music";
const GENRE_TAGS_AS_IS_KEY = "use_genre_tags_as_is";

/**
 * Whether the server keeps genres exactly as tagged, which turns off aliases,
 * merging genres and restoring missing default genres. False without the scope
 * to read core config, or when the server refuses the read or the connection
 * drops; the server still refuses those actions.
 */
export const readGenreTagsAsIs = async function (): Promise<boolean> {
  if (!authManager.hasScope(Scope.CONFIG_CORE_READ)) return false;
  try {
    return (
      (await api.getCoreConfigValue(
        MUSIC_CORE_DOMAIN,
        GENRE_TAGS_AS_IS_KEY,
      )) === true
    );
  } catch (error) {
    if (
      error instanceof ApiCommandError ||
      error instanceof ConnectionLostError
    )
      return false;
    throw error;
  }
};

/** Null until the setting is read, so gated actions don't flash in and out. */
export function useGenreTagsAsIs() {
  const genreTagsAsIs = ref<boolean | null>(null);
  onMounted(async () => {
    genreTagsAsIs.value = await readGenreTagsAsIs();
  });
  return genreTagsAsIs;
}
