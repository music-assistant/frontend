import type { PatchCable } from "@/components/genre/GenrePatchBayCables.vue";
import {
  cablePath,
  cableWidth,
  inGenreCount,
  isRemovedTag,
  tagColour,
} from "@/helpers/genre_patchbay";
import { isRenamedTag } from "@/helpers/genre_sources";
import type { GenreTag } from "@/plugins/api/interfaces";
import { computed, type Ref } from "vue";
import { useI18n } from "vue-i18n";

const NEUTRAL_COLOUR = "rgb(var(--v-theme-on-surface))";
const OVERFLOW_CABLE_WIDTH = 5;

export interface PatchBaySelection {
  kind: "tag" | "genre";
  id: string;
}
export interface Point {
  x: number;
  y: number;
}

interface CableSources {
  tags: Ref<GenreTag[]>;
  selection: Ref<PatchBaySelection | null>;
  // jack centres by data-jack name, relative to the bay
  jacks: Ref<Record<string, Point>>;
  genreId: Ref<number>;
  vertical: Ref<boolean>;
  // the source genre under the pointer
  hovered: Ref<string | null>;
  // source genres folded into the overflow pill
  hiddenCount: Ref<number>;
}

/** The cables of the bay and what the selection lights up. */
export const usePatchBayCables = function ({
  tags,
  selection,
  jacks,
  genreId,
  vertical,
  hovered,
  hiddenCount,
}: CableSources) {
  const { t } = useI18n();
  const maxCount = computed(() =>
    Math.max(1, ...tags.value.map((tag) => tag.count)),
  );

  // what the selection lights up: the tags and the genres it is wired to
  const hot = computed(() => {
    const picked = selection.value;
    if (!picked) return null;
    if (picked.kind === "tag") {
      const tag = tags.value.find((row) => row.tag === picked.id);
      return {
        tags: new Set([picked.id]),
        genres: new Set(tag?.genres.map((g) => String(g.genre_id))),
      };
    }
    return {
      tags: new Set(
        tags.value
          .filter((tag) =>
            tag.genres.some((g) => String(g.genre_id) === picked.id),
          )
          .map((tag) => tag.tag),
      ),
      genres: new Set([picked.id]),
    };
  });
  const buildCables = function (fanOutLayer: boolean): PatchCable[] {
    const cables: PatchCable[] = [];
    tags.value.forEach((tag, row) => {
      const from = jacks.value[`tag:${tag.tag}`];
      for (const genre of tag.genres) {
        const own = genre.genre_id === genreId.value;
        if (own === fanOutLayer) continue;
        const to = jacks.value[own ? "in" : `genre:${genre.genre_id}`];
        if (!from || !to) continue;
        const lit =
          selection.value?.id === tag.tag ||
          selection.value?.id === String(genre.genre_id);
        const pointed = hovered.value === tag.tag;
        // cables to other genres would cross everything, so only on demand
        if (fanOutLayer && !lit && !pointed) continue;
        const items = own ? inGenreCount(tag) : tag.count;
        const count = items.toLocaleString();
        const removed = own && isRemovedTag(tag);
        let label: string;
        if (removed)
          label = t("genre_manage.patchbay_cable_removed", { tag: tag.tag });
        else if (isRenamedTag(tag.tag, genre.name))
          label = t("genre_manage.patchbay_cable_renamed", {
            tag: tag.tag,
            genre: genre.name,
            count,
          });
        else
          label = t("genre_manage.patchbay_cable_same", {
            tag: tag.tag,
            count,
          });
        cables.push({
          key: `${tag.tag}:${genre.genre_id}`,
          tag: tag.tag,
          path: cablePath(from.x, from.y, to.x, to.y, vertical.value),
          width: cableWidth(items, maxCount.value, lit),
          colour: lit || pointed ? tagColour(row) : NEUTRAL_COLOUR,
          selected: lit,
          hovered: pointed,
          dim: !!hot.value && !lit,
          removed,
          label,
        });
      }
    });
    return cables;
  };

  // one neutral cable for everything behind the overflow pill
  const overflowCable = function (): PatchCable[] {
    const from = jacks.value.overflow;
    const to = jacks.value.in;
    if (!hiddenCount.value || !from || !to) return [];
    return [
      {
        key: "overflow",
        tag: null,
        path: cablePath(from.x, from.y, to.x, to.y, vertical.value),
        width: OVERFLOW_CABLE_WIDTH,
        colour: NEUTRAL_COLOUR,
        selected: false,
        hovered: false,
        dim: !!hot.value,
        removed: false,
        label: "",
      },
    ];
  };

  const mainCables = computed(() => [
    ...buildCables(false),
    ...overflowCable(),
  ]);
  const fanOutCables = computed(() => buildCables(true));

  return { hot, mainCables, fanOutCables };
};
