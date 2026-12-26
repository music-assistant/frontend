import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { setUserPreference } from "@/composables/userPreferences";
import { isShown } from "@/helpers/shown_elements";
import { formatCount } from "@/helpers/statistics_format";
import { approximateHours, wrapMonths } from "@/helpers/statistics_wrap";
import { getImageThumbForItem } from "@/helpers/utils";
import api, { ConnectionState } from "@/plugins/api";
import {
  ImageType,
  Scope,
  type ItemMapping,
  type StatisticsSeasonalWrap,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { computed, ref, shallowRef, watch } from "vue";

// module level, so the dialog opens from anywhere
const wrap = shallowRef<StatisticsSeasonalWrap | null>(null);
const open = ref(false);
const loading = ref(false);
// a wrap is one user's own, so it is dropped when another user signs in on this page
let owner: string | undefined;
// whether a request for the owner's wrap has finished, after which reconnects load quietly
let loaded = false;
// whether the next request that finishes may open the dialog by itself
let offered = false;
// the dialog only shows with a wrap, so it closes when the wrap held is dropped
watch(wrap, (value) => {
  if (!value) open.value = false;
});

// user preference holding the period of the last wrap the user closed
const WRAP_SEEN_PREFERENCE = "statistics.wrapSeen";
const seenPeriod = () => store.currentUser?.preferences?.[WRAP_SEEN_PREFERENCE];

// closing the dialog, however it was opened, marks the wrap held as seen
watch(open, (isOpen) => {
  const period = wrap.value?.summary.period;
  if (isOpen || !period || seenPeriod() === period) return;
  void setUserPreference(WRAP_SEEN_PREFERENCE, period);
});

// not every dialog sets the store's dialogActive
const DIALOG = '[role="dialog"], [role="alertdialog"]';

// large enough for the biggest cover the wrap shows, and one size so each image loads once
const ARTWORK_SIZE = 512;

/** The artwork url the wrap shows for an item, undefined when it has none. */
export const wrapArtworkUrl = (item: ItemMapping) =>
  getImageThumbForItem(item, ImageType.THUMB, ARTWORK_SIZE);

const locale = useCanonicalLocale();
const months = computed(() =>
  wrap.value
    ? $t("statistics_wrap_months", {
        ...wrapMonths(wrap.value.summary, locale.value),
      })
    : "",
);
const hours = computed(() => {
  const count = approximateHours(
    wrap.value?.summary.total_listening_seconds ?? 0,
  );
  // plays of tracks without a known length add no time, so a wrap of only those has no hours
  if (!count) return "";
  return $t("statistics_wrap_hours", count, {
    named: { count: formatCount(count, locale.value) },
  });
});
// the covers of the top tracks, each once, as several tracks can share an album
const artwork = computed(() => [
  ...new Set(
    (wrap.value?.top_tracks ?? [])
      .map((entry) => wrapArtworkUrl(entry.item))
      .filter((url): url is string => !!url),
  ),
]);

/**
 * Let the dialog open by itself after the next request for the wrap, if the
 * user has not closed that wrap before and no other dialog, fullscreen player
 * or frameless (kiosk) view is shown. Only that request may open it.
 */
export function offerSeasonalWrap(): void {
  offered = true;
}

async function load(): Promise<void> {
  if (
    api.state.value !== ConnectionState.INITIALIZED ||
    !authManager.hasScope(Scope.LIBRARY_READ)
  )
    return;
  const user = store.currentUser?.user_id;
  if (user !== owner) {
    wrap.value = null;
    loaded = false;
  }
  owner = user;
  loading.value = !loaded;
  try {
    wrap.value = await api.getSeasonalWrap();
    // another dialog, the fullscreen player and a kiosk view keep the screen
    if (
      offered &&
      wrap.value &&
      wrap.value.summary.period !== seenPeriod() &&
      !store.dialogActive &&
      !isShown(DIALOG) &&
      !store.showFullscreenPlayer &&
      !store.frameless
    )
      open.value = true;
  } catch {
    // an extra, so a failure stays quiet: the wrap held is kept and the next connection asks again
  } finally {
    offered = false;
    loading.value = false;
    loaded = true;
  }
}

/**
 * The current user's seasonal wrap and whether its dialog is open.
 *
 * `load` asks the server for the signed-in user's wrap while connected, if
 * the user may read the library; otherwise it does nothing. A failed request
 * keeps the wrap already held. `wrap` is null when the user has none or none
 * could be loaded yet. `loading` is true while the first request for the
 * signed-in user's wrap is under way. `months` names the wrap's months ("Dec to Feb"),
 * `hours` its listening time ("About 94 hours"), empty when that is unknown, and
 * `artwork` holds the covers of its top tracks, the first being the wrap's own.
 * Closing the dialog marks the wrap held as seen, so `offerSeasonalWrap` leaves it closed.
 */
export function useSeasonalWrap() {
  return { wrap, open, loading, months, hours, artwork, load };
}
