import {
  DEFAULT_TRACK_COLUMNS,
  offeredTrackColumns,
  visibleTrackColumns,
  type OptionalTrackColumn,
} from "@/components/track-table/trackTableColumns";
import { clickPlaysItem } from "@/composables/clickActions";
import { useUserPreferences } from "@/composables/userPreferences";
import { expertMode } from "@/helpers/expert_mode";
import type { MediaItemType } from "@/plugins/api/interfaces";
import {
  useElementSize,
  useMediaQuery,
  type MaybeComputedElementRef,
} from "@vueuse/core";
import { computed, toValue, type MaybeRefOrGetter } from "vue";

const COLUMNS_PREF_KEY = "track_table.columns";

/**
 * The track table's columns: the ones the user switched on, remembered per
 * user, the ones the column picker offers on the user's experience, and the
 * ones shown at the current width of the table element, on this kind of device
 * and for these rows.
 */
export function useTrackTableColumns(
  table: MaybeComputedElementRef,
  rows: MaybeRefOrGetter<MediaItemType[]>,
) {
  const { getPreference, setPreference } = useUserPreferences();
  const { width } = useElementSize(table);
  const isTouch = useMediaQuery("(hover: none)");

  const enabledColumns = getPreference<OptionalTrackColumn[]>(
    COLUMNS_PREF_KEY,
    DEFAULT_TRACK_COLUMNS,
  );

  // no play column when a tap on every playable row already plays it
  const showPlayColumn = computed(
    () =>
      isTouch.value &&
      toValue(rows).some((item) => item.is_playable && !clickPlaysItem(item)),
  );

  const offeredColumns = computed(() => offeredTrackColumns(expertMode()));

  // a column that is no longer offered stays switched on in the preference, so
  // it is back once the user returns to the expert experience
  const visibleColumns = computed(() =>
    visibleTrackColumns(
      enabledColumns.value.filter((column) =>
        offeredColumns.value.includes(column),
      ),
      width.value,
      showPlayColumn.value,
    ),
  );

  const setEnabledColumns = function (columns: OptionalTrackColumn[]) {
    setPreference(COLUMNS_PREF_KEY, columns);
  };

  return { enabledColumns, offeredColumns, visibleColumns, setEnabledColumns };
}
