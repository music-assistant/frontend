import type { StoredState } from "@/composables/useItemsListing";
import { returnedByHistory } from "@/helpers/navigation";
import { watch } from "vue";
import { useRoute, useRouter } from "vue-router";

// each visit holds every row it had loaded, so only the most recent are kept;
// a page can have six listings
const MAX_VISITS = 30;

// by history entry and listing, the most recent last
const visits = new Map<string, StoredState>();
// the listing that was left last, unless it could not be remembered
let latestKey: string | undefined;

/**
 * Remembers how a listing is left, to show it that way again.
 *
 * @param backOnly - Only recall a visit when the user comes back to it through
 *   history, not when the listing is opened anew right after it was left.
 */
export function useListingVisits(backOnly = false) {
  const route = useRoute();
  const router = useRouter();

  // taken on arrival: going back has already moved history when a listing is left
  const currentPosition = () => router.options.history.state.position;
  let position = currentPosition();
  watch(
    () => route.fullPath,
    () => (position = currentPosition()),
  );

  // a detail page can open its listing before the parent is loaded
  const keyOf = (path: string, parentUri?: string) =>
    [position, path, backOnly ? "" : parentUri].join("|");

  /** Keep how the listing is left. */
  function rememberVisit(visit: StoredState) {
    const key = keyOf(visit.path, visit.parentUri);
    visits.delete(key);
    visits.set(key, copyVisit(visit));
    if (!backOnly) latestKey = key;
    if (visits.size > MAX_VISITS) visits.delete(visits.keys().next().value!);
  }

  /** Drop an earlier visit of a listing that is left without rows to keep. */
  function forgetVisit(path: string, parentUri?: string) {
    visits.delete(keyOf(path, parentUri));
    if (!backOnly) latestKey = undefined;
  }

  /** How the listing was left, when that is how it should show again. */
  function recallVisit(path: string, parentUri?: string) {
    const returned = returnedByHistory(router)
      ? visits.get(keyOf(path, parentUri))
      : undefined;
    if (returned) return copyVisit(returned);
    if (backOnly) return undefined;
    const latest = latestKey === undefined ? undefined : visits.get(latestKey);
    if (latest?.path !== path || latest.parentUri !== parentUri)
      return undefined;
    return copyVisit(latest);
  }

  return { rememberVisit, forgetVisit, recallVisit };
}

/** Forget every remembered visit. */
export function clearListingVisits() {
  visits.clear();
  latestKey = undefined;
}

// a page can still come in after the listing is left, and a listing that is
// back goes on with its rows, while the visit stays the way it was left
function copyVisit(visit: StoredState): StoredState {
  return {
    ...visit,
    pagedItems: [...visit.pagedItems],
    params: { ...visit.params },
  };
}
