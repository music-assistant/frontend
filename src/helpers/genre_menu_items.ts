import type { ContextMenuItem } from "@/helpers/context_menu_item";
import { MediaType, type MediaItemType } from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { Ban } from "@lucide/vue";

// media types whose genres the remove-genre dialog can change
const REMOVE_GENRE_MEDIA_TYPES = [
  MediaType.TRACK,
  MediaType.ALBUM,
  MediaType.ARTIST,
];

/** The entry removing a genre from the selected library items, if it applies. */
export const removeGenreMenuItem = function (
  items: MediaItemType[],
  managesLibrary: boolean,
): ContextMenuItem | undefined {
  const applies =
    managesLibrary &&
    items.every(
      (item) =>
        REMOVE_GENRE_MEDIA_TYPES.includes(item.media_type) &&
        item.provider === "library",
    );
  if (!applies) return undefined;
  return {
    label: "genre_manage.remove_genre",
    labelArgs: [],
    action: () => {
      eventbus.emit("removeGenreDialog", { items });
      eventbus.emit("clearSelection");
    },
    icon: Ban,
  };
};
