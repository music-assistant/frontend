import { getEventPosition } from "@/composables/useHoldToOpenMenu";
import { readGenreTagsAsIs } from "@/composables/useGenreTagsAsIs";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import { aliasTagsOfSource, findGenreSource } from "@/helpers/genre_sources";
import { api } from "@/plugins/api";
import {
  Scope,
  type Genre,
  type GenreSource,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { ArrowUpRight, Ban, Split, Unlink } from "@lucide/vue";
import { computed, ref, type Ref } from "vue";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";

export interface GenreTagTarget {
  genre: Genre;
  tag: string;
}

/** The context menu of a genre chip on an item, with the dialogs some of its actions open. */
export const useGenreChipMenu = function (
  item: () => MediaItemType,
  sources: Ref<GenreSource[]>,
  reload: () => Promise<void>,
) {
  const router = useRouter();
  const unplug = ref<GenreTagTarget | null>(null);
  const makeOwnGenre = ref<GenreTagTarget | null>(null);

  // only a library manager can change which genres a library item carries
  const canManage = computed(
    () =>
      item().provider === "library" &&
      authManager.hasScope(Scope.LIBRARY_MANAGE),
  );

  const openGenre = (genre: Genre) =>
    router.push({
      name: "genre",
      params: { provider: genre.provider, itemId: genre.item_id },
    });

  const removeFromItem = async function (genre: Genre) {
    const { media_type, item_id } = item();
    try {
      await api.excludeGenreFromItem(genre.item_id, media_type, item_id);
      toast.success($t("genre_manage.removed_from_item", [genre.name]));
    } catch {
      toast.error($t("genre_manage.remove_from_item_failed"));
      return;
    }
    await reload();
    eventbus.emit("genreExcluded");
  };

  const showGenreMenu = async function (event: Event, genre: Genre) {
    const position = getEventPosition(event);
    const asIs = await readGenreTagsAsIs();
    const aliasTags = asIs
      ? []
      : aliasTagsOfSource(findGenreSource(sources.value, genre), genre);
    const items: ContextMenuItem[] = [
      {
        label: "genre_manage.remove_from_item",
        icon: Ban,
        action: () => removeFromItem(genre),
        hide: !canManage.value,
      },
      ...aliasTags.flatMap((tag): ContextMenuItem[] => [
        {
          label: "genre_manage.unplug_from",
          labelArgs: { tag, genre: genre.name },
          icon: Unlink,
          action: () => {
            unplug.value = { genre, tag };
          },
          hide: !canManage.value,
        },
        {
          label: "genre_manage.make_own_genre",
          labelArgs: { tag },
          icon: Split,
          action: () => {
            makeOwnGenre.value = { genre, tag };
          },
          hide: !canManage.value,
        },
      ]),
      {
        label: "genre_manage.open_genre",
        icon: ArrowUpRight,
        action: () => openGenre(genre),
      },
    ];
    eventbus.emit("contextmenu", {
      items,
      posX: position.x,
      posY: position.y,
    });
  };

  return { showGenreMenu, unplug, makeOwnGenre };
};
