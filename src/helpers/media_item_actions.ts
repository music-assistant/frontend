// Shared handlers for the click/play/menu interactions on a media item,
// dispatching to the details views and the item context menu.
import { clickPlaysItem, readClickSetting } from "@/composables/clickActions";
import { useStartingItems } from "@/composables/useStartingItems";
import { detailRoute } from "@/helpers/author_narrator";
import { browseRoute } from "@/helpers/browse_path";
import { openExternalItem } from "@/helpers/open_external_item";
import {
  playMedia,
  playMediaFrom,
  reportPlayError,
} from "@/helpers/play_media";
import {
  showContextMenuForMediaItem,
  showPlayMenuForMediaItem,
  type ContextMenuOptions,
} from "@/layouts/default/ItemContextMenu.vue";
import { isExternalItem, itemIsAvailable } from "@/plugins/api/helpers";
import {
  BrowseFolder,
  MediaItemType,
  MediaItemTypeOrItemMapping,
  MediaType,
  SortDirection,
  SortField,
} from "@/plugins/api/interfaces";
import router from "@/plugins/router";
import { store } from "@/plugins/store";

// Play behaviour is configured on the queue controller so every client resolves it
// the same way; this is the value that differs from the (server) default.
const PLAY_ACTION_PLAY_TRACK = "play_track";

/**
 * Handle a click on the play button of a media item, or of several played together.
 *
 * posX/posY anchor the play menu, which is shown instead of playing directly
 * when there is no usable active player or when forceMenu is set. sortBy is the
 * sort order of the list the item was played from. A track within an album or
 * playlist follows the configured play action: continue from that track, or
 * play only the track itself. tracksSortBy is the order the item's own tracks
 * are shown in, so an album or playlist played from its page plays that way.
 * A repeated click on an item that is still starting does nothing.
 */
export const handlePlayBtnClick = async function (
  item: MediaItemTypeOrItemMapping | MediaItemTypeOrItemMapping[],
  posX: number,
  posY: number,
  parentItem?: MediaItemType,
  forceMenu?: boolean,
  sortBy?: string,
  tracksSortBy?: string,
  sortField?: SortField,
  sortDirection?: SortDirection,
  tracksSortField?: SortField,
  tracksSortDirection?: SortDirection,
) {
  // we show the play menu for the item once (if playerTip has not been dismissed)
  if (!forceMenu && store.activePlayer?.available) {
    const { isStarting, markStarting } = useStartingItems();
    if (!Array.isArray(item) && isStarting(item.uri)) return;
    if (
      !Array.isArray(item) &&
      item.media_type == MediaType.TRACK &&
      (parentItem?.media_type == MediaType.PLAYLIST ||
        parentItem?.media_type == MediaType.ALBUM) &&
      store.activePlayerQueue
    ) {
      // special case: playing a track within a playlist/album - continue from
      // there, unless the user configured the play button to play just the track
      // mark it before reading that setting, so a second press meanwhile is ignored
      const clearStarting = markStarting([item.uri]);
      const playAction = await readClickSetting(
        parentItem.media_type == MediaType.PLAYLIST
          ? "default_play_action_playlist_track"
          : "default_play_action_album_track",
      );
      clearStarting();
      if (playAction != PLAY_ACTION_PLAY_TRACK) {
        playMediaFrom(
          parentItem.uri,
          item,
          sortField
            ? { sort_field: sortField, sort_direction: sortDirection }
            : sortBy
              ? { sort_by: sortBy }
              : {},
        );
        return;
      }
    }
    // else: play the item directly
    const playOptions = tracksSortField
      ? {
          sort_field: tracksSortField,
          sort_direction: tracksSortDirection,
        }
      : tracksSortBy
        ? { sort_by: tracksSortBy }
        : undefined;
    if (playOptions) playMedia(item, undefined, playOptions);
    else playMedia(item);
    return;
  }
  showPlayMenuForMediaItem(
    item,
    parentItem,
    posX,
    posY,
    tracksSortBy,
    tracksSortField,
    tracksSortDirection,
  ).catch(reportPlayError);
};

/**
 * Handle a click on the play button of one version of a media item.
 *
 * versionUri is the provider uri of that version. posX/posY anchor the play menu,
 * which is shown instead when there is no usable active player.
 */
export const handlePlayVersionBtnClick = function (
  item: MediaItemType,
  versionUri: string,
  posX: number,
  posY: number,
) {
  if (store.activePlayer?.available) {
    playMedia(versionUri, undefined, { pin_source: true });
    return;
  }
  showPlayMenuForMediaItem(
    { ...item, uri: versionUri },
    undefined,
    posX,
    posY,
    undefined,
    undefined,
    undefined,
    true,
  ).catch(reportPlayError);
};

/**
 * Handle a click on a media item, opening its details view or playing it.
 *
 * posX/posY anchor the menu for item types that show one instead. sortBy is
 * the sort order of the list the item was clicked in, used when the click plays it.
 */
export const handleMediaItemClick = async function (
  item: MediaItemTypeOrItemMapping,
  posX: number,
  posY: number,
  parentItem?: MediaItemType,
  sortBy?: string,
  sortField?: SortField,
  sortDirection?: SortDirection,
) {
  // open menu when item is unavailable so the user has a way to remove/refresh the item
  // (an external item is looked up when it is opened or played)
  if (!itemIsAvailable(item) && !isExternalItem(item)) {
    handleMenuBtnClick(item, posX, posY, undefined, false);
    return;
  }

  // folder items always open in browse view
  if (item.media_type == MediaType.FOLDER) {
    router.push(browseRoute((item as BrowseFolder).path));
    return;
  }

  // open menu for collection items
  if (item.media_type == MediaType.COLLECTION) {
    router.push({
      name: "collection",
      params: {
        itemId: item.item_id,
        provider: item.provider,
      },
    });
    return;
  }

  // play the item straight away if its configured click-action is "play"
  if (clickPlaysItem(item)) {
    return handlePlayBtnClick(
      item,
      posX,
      posY,
      parentItem,
      undefined,
      sortBy,
      undefined,
      sortField,
      sortDirection,
    );
  }

  // all other: go to details view
  if (isExternalItem(item)) return openExternalItem(item);
  router.push(detailRoute(item));
};

/**
 * Handle a click on the context menu button of one or more media items.
 *
 * posX/posY anchor the menu. Set includePlayMenuItems to false to leave out the
 * play actions. sortBy is the sort order of the list the items came from.
 */
export const handleMenuBtnClick = function (
  item: MediaItemTypeOrItemMapping | MediaItemTypeOrItemMapping[],
  posX: number,
  posY: number,
  parentItem?: MediaItemType,
  includePlayMenuItems = true,
  sortBy?: string,
  sortField?: SortField,
  sortDirection?: SortDirection,
  options?: ContextMenuOptions,
) {
  const mediaItems: MediaItemTypeOrItemMapping[] = Array.isArray(item)
    ? item
    : [item];
  showContextMenuForMediaItem(
    mediaItems,
    parentItem,
    posX,
    posY,
    includePlayMenuItems,
    includePlayMenuItems,
    sortBy,
    options,
    sortField,
    sortDirection,
  );
};
