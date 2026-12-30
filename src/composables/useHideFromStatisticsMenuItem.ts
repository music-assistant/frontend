import type { ContextMenuItem } from "@/helpers/context_menu_item";
import api from "@/plugins/api";
import {
  MediaType,
  Scope,
  type MediaItemTypeOrItemMapping,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import ChartColumnOff from "@/components/icons/ChartColumnOff.vue";
import { toast } from "vue-sonner";

export function useHideFromStatisticsMenuItem(
  item: MediaItemTypeOrItemMapping,
  inOwnStatistics: boolean,
): ContextMenuItem | undefined {
  if (
    !inOwnStatistics ||
    item.media_type !== MediaType.TRACK ||
    !authManager.hasScope(Scope.LIBRARY_WRITE)
  ) {
    return undefined;
  }

  return {
    label: "statistics_hide_track",
    action: async () => {
      try {
        await api.hideTrack(
          item.item_id,
          item.provider,
          item.name,
          "image" in item ? (item.image ?? undefined) : undefined,
          { suppressGlobalError: true },
        );
        eventbus.emit("statisticsHiddenTracksChanged");
        toast.success($t("statistics_hidden_track_added"), {
          action: {
            label: $t("statistics_hidden_track_undo"),
            onClick: async () => {
              try {
                await api.showTrack(item.item_id, item.provider, {
                  suppressGlobalError: true,
                });
                eventbus.emit("statisticsHiddenTracksChanged");
                toast.success($t("statistics_hidden_track_removed"));
              } catch {
                toast.error($t("statistics_hidden_track_undo_failed"));
              }
            },
          },
        });
      } catch {
        toast.error($t("statistics_hidden_track_failed"));
      }
    },
    icon: ChartColumnOff,
  };
}
