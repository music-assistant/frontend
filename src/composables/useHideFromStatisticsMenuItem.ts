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
import { EyeOff } from "@lucide/vue";
import { toast } from "vue-sonner";

export function useHideFromStatisticsMenuItem(
  item: MediaItemTypeOrItemMapping,
): ContextMenuItem | undefined {
  if (
    item.media_type !== MediaType.TRACK ||
    !authManager.hasScope(Scope.LIBRARY_WRITE)
  ) {
    return undefined;
  }

  return {
    label: "statistics_hide_track",
    action: async () => {
      await api.hideTrack(item.item_id, item.provider, item.name);
      eventbus.emit("statisticsHiddenTracksChanged");
      toast.success($t("statistics_hidden_track_added"));
    },
    icon: EyeOff,
  };
}
