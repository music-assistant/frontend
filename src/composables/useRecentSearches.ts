import {
  updateUserPreferences,
  useUserPreferences,
} from "@/composables/userPreferences";
import type { CommandOptions } from "@/plugins/api";
import { $t } from "@/plugins/i18n";
import { computed, ref } from "vue";
import { toast } from "vue-sonner";

const MAX_RECENT_SEARCHES = 5;
const RECENT_SEARCHES_PREF_KEY = "search.recent";

/**
 * The last searches of the signed-in user, newest first, kept on the user's
 * profile so they are the same on every device.
 */
export function useRecentSearches() {
  const { getPreference } = useUserPreferences();
  const stored = getPreference<string[]>(RECENT_SEARCHES_PREF_KEY, []);
  // a write waits for the ones before it, so a removed search is hidden here
  // until its own write is done
  const removing = ref<string[]>([]);

  const recentSearches = computed(() =>
    removing.value
      .reduce(withoutSearch, stored.value)
      .slice(0, MAX_RECENT_SEARCHES),
  );

  /** Put a search at the top of the list. */
  const addRecentSearch = (term: string) => {
    void changeRecentSearches((terms) =>
      [term, ...withoutSearch(terms, term)].slice(0, MAX_RECENT_SEARCHES),
    );
  };

  /** Take a search off the list and tell the user how that went. */
  const removeRecentSearch = async (term: string) => {
    removing.value.push(term);
    const removed = await changeRecentSearches(
      (terms) => withoutSearch(terms, term),
      { suppressGlobalError: true },
    );
    removing.value = removing.value.filter((existing) => existing !== term);

    if (removed) toast.success($t("recent_search_removed"));
    else toast.error($t("recent_search_remove_failed"));
  };

  return { recentSearches, addRecentSearch, removeRecentSearch };
}

/** The searches without one of them, whatever its capitals. */
function withoutSearch(terms: string[], term: string) {
  return terms.filter(
    (existing) => existing.toLowerCase() !== term.toLowerCase(),
  );
}

/** Change the stored list as it stands when the write's turn comes. */
function changeRecentSearches(
  change: (terms: string[]) => string[],
  options?: CommandOptions,
) {
  return updateUserPreferences(
    (current) => ({
      ...current,
      [RECENT_SEARCHES_PREF_KEY]: change(
        (current[RECENT_SEARCHES_PREF_KEY] as string[] | undefined) ?? [],
      ),
    }),
    options,
  );
}
