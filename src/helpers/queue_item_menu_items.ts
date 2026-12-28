// shared logic to build the per-item context menu for the fullscreen queue list
import {
  gotoRadio,
  radioActionLabelKey,
  radioSupported,
} from "@/helpers/radio";
import { useShareLinkPreviewMenuItem } from "@/composables/useShareLinkPreviewMenuItem";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import { openExternalItem } from "@/helpers/open_external_item";
import { reportPlayError } from "@/helpers/play_media";
import api from "@/plugins/api";
import { isExternalItem } from "@/plugins/api/helpers";
import { MediaType, QueueItem } from "@/plugins/api/interfaces";
import router from "@/plugins/router";
import { store } from "@/plugins/store";
import {
  ArrowDownToLine,
  CirclePlay,
  Info,
  Orbit,
  SkipForward,
  Trash2,
} from "@lucide/vue";
import { markRaw } from "vue";

// Builds the context-menu entries for a single queue item. Items up to and
// including the last item the player holds are locked (already cued in the
// stream), so they can't be moved or removed.
export const getQueueItemMenuItems = (
  item: QueueItem,
  index: number,
): ContextMenuItem[] => {
  const queue = store.activePlayerQueue;
  if (!queue) return [];
  const queueId = queue.queue_id;
  const lockedIndex = queue.last_locked_index;
  const locked = index <= (lockedIndex ?? 0);

  const menuItems: ContextMenuItem[] = [
    {
      label: "play_now",
      labelArgs: [],
      action: () =>
        api
          .queueCommandPlayIndex(queueId, item.queue_item_id)
          .catch(reportPlayError),
      icon: markRaw(CirclePlay),
      disabled: index === queue.current_index || index === lockedIndex,
    },
    {
      label: "play_next",
      labelArgs: [],
      action: () => api.queueCommandMoveNext(queueId, item.queue_item_id),
      icon: markRaw(SkipForward),
      disabled: locked,
    },
  ];

  // go to this item's radio (a dynamic playlist generated from it as the seed)
  const mediaItem = item.media_item;
  if (mediaItem) {
    const sharePreviewItem = useShareLinkPreviewMenuItem(mediaItem);
    if (sharePreviewItem) menuItems.push(sharePreviewItem);
  }
  if (mediaItem && radioSupported(mediaItem)) {
    menuItems.push({
      label: radioActionLabelKey(mediaItem),
      labelArgs: [],
      action: () => gotoRadio(mediaItem),
      icon: Orbit,
      disabled: false,
    });
  }

  // quick reorder / remove (drag the handle for fine-grained moves)
  menuItems.push(
    {
      label: "queue_move_end",
      labelArgs: [],
      action: () => api.queueCommandMoveItemEnd(queueId, item.queue_item_id),
      icon: markRaw(ArrowDownToLine),
      disabled: locked,
    },
    {
      label: "queue_delete",
      labelArgs: [],
      action: () => api.queueCommandDelete(queueId, item.queue_item_id),
      icon: markRaw(Trash2),
      disabled: locked,
    },
  );

  // tracks can be opened in their detail page (closes the fullscreen player)
  if (mediaItem?.media_type === MediaType.TRACK) {
    menuItems.push({
      label: "show_info",
      labelArgs: [],
      action: () => {
        store.showFullscreenPlayer = false;
        if (isExternalItem(mediaItem)) {
          openExternalItem(mediaItem);
          return;
        }
        router.push({
          name: mediaItem.media_type,
          params: { itemId: mediaItem.item_id, provider: mediaItem.provider },
        });
      },
      icon: markRaw(Info),
      disabled: false,
    });
  }

  return menuItems;
};
