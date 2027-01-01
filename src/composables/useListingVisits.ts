import type { StoredState } from "@/composables/useItemsListing";
import { returnedByHistory } from "@/helpers/navigation";
import { watch } from "vue";
import { useRoute, useRouter } from "vue-router";

// each visit holds every row it had loaded, so only the most recent are kept
const MAX_VISITS = 10;

// by history entry and listing, the most recent last
const visits = new Map<string, StoredState>();
// the listing that was left last, unless it could not be remembered
let latestKey: string | undefined;

/** Remembers how listings were left, to show them that way on the way back. */
export function useListingVisits() {
  const route = useRoute();
  const router = useRouter();

  // taken on arrival: going back has already moved history when a listing is left
  const currentPosition = () => router.options.history.state.position;
  let position = currentPosition();
  watch(
    () => route.fullPath,
    () => (position = currentPosition()),
  );

  const keyOf = (path: string, parentUri?: string) =>
    [position, path, parentUri].join("|");

  /** Keep how the listing is left. */
  function rememberVisit(visit: StoredState) {
    const key = keyOf(visit.path, visit.parentUri);
    visits.delete(key);
    visits.set(key, visit);
    latestKey = key;
    if (visits.size > MAX_VISITS) visits.delete(visits.keys().next().value!);
  }

  /** Drop an earlier visit of a listing that is left without rows to keep. */
  function forgetVisit(path: string, parentUri?: string) {
    visits.delete(keyOf(path, parentUri));
    latestKey = undefined;
  }

  /** How the listing was left, when the user came back to it through history. */
  function returnedVisit(path: string, parentUri?: string) {
    if (!returnedByHistory(router)) return undefined;
    return copyVisit(visits.get(keyOf(path, parentUri)));
  }

  /** How the listing was left, when no other remembered listing was left since. */
  function latestVisit(path: string, parentUri?: string) {
    const visit = latestKey === undefined ? undefined : visits.get(latestKey);
    if (visit?.path !== path || visit.parentUri !== parentUri) return undefined;
    return copyVisit(visit);
  }

  return { rememberVisit, forgetVisit, returnedVisit, latestVisit };
}

/** Forget every remembered visit. */
export function clearListingVisits() {
  visits.clear();
  latestKey = undefined;
}

// the listing goes on with these, while an earlier history entry may still
// need them the way they were left
function copyVisit(visit: StoredState | undefined): StoredState | undefined {
  return (
    visit && {
      ...visit,
      pagedItems: [...visit.pagedItems],
      params: { ...visit.params },
    }
  );
}
