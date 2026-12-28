import { useCableDrag, type CableDrag } from "@/composables/useCableDrag";
import type { PatchBaySelection } from "@/composables/usePatchBayCables";
import {
  canUnplug,
  isGenreName,
  type FanOutGenre,
} from "@/helpers/genre_patchbay";
import { api } from "@/plugins/api";
import type { Genre, GenreTag } from "@/plugins/api/interfaces";
import { computed, ref, watch, type Ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";

const CENTER_TARGET = "center";

interface ActionSources {
  bay: Readonly<Ref<HTMLElement | null>>;
  genre: () => Genre;
  tags: Ref<GenreTag[]>;
  reloadTags: () => Promise<void>;
  // the genre itself has changed and needs loading again
  onChanged: () => void;
}

/** What can be picked, plugged, moved and unplugged in the bay. */
export const usePatchBayActions = function ({
  bay,
  genre,
  tags,
  reloadTags,
  onChanged,
}: ActionSources) {
  const { t } = useI18n();
  const router = useRouter();

  const selection = ref<PatchBaySelection | null>(null);
  const plugCandidate = ref<GenreTag | null>(null);
  const unplugOpen = ref(false);
  const unplugTag = ref<string | null>(null);
  const unplugTargetId = ref<string | null>(null);
  const searchPressed = ref<GenreTag | null>(null);
  const genreId = computed(() => Number(genre().item_id));

  const barMode = computed(() => {
    if (plugCandidate.value) return "plug";
    return selection.value?.kind ?? "idle";
  });

  const refresh = async function () {
    selection.value = null;
    plugCandidate.value = null;
    await reloadTags();
    onChanged();
  };

  const selectTag = (tag: string) => {
    plugCandidate.value = null;
    selection.value =
      selection.value?.id === tag ? null : { kind: "tag", id: tag };
  };
  const clearSelection = () => {
    selection.value = null;
    plugCandidate.value = null;
  };

  // a live reload can take away what is picked
  watch(tags, (rows) => {
    const picked = selection.value;
    if (!picked) return;
    const stillThere = rows.some((row) =>
      picked.kind === "tag"
        ? row.tag === picked.id
        : row.genres.some((g) => String(g.genre_id) === picked.id),
    );
    if (!stillThere) selection.value = null;
  });

  const canUnplugTag = (name: string | undefined) => {
    const tag = tags.value.find((row) => row.tag === name);
    return !!tag && canUnplug(tag, genreId.value);
  };
  const selectionCanUnplug = computed(() => canUnplugTag(selection.value?.id));

  const openUnplug = function (tag: string, targetId: string | null = null) {
    if (!canUnplugTag(tag)) return;
    unplugTag.value = tag;
    unplugTargetId.value = targetId;
    unplugOpen.value = true;
  };

  const onDrop = function (dragged: CableDrag, target: string | null) {
    if (dragged.fromSearch) {
      if (target === CENTER_TARGET && searchPressed.value)
        plugCandidate.value = searchPressed.value;
      return;
    }
    if (target !== CENTER_TARGET) openUnplug(dragged.tag, target);
  };
  const { drag, press, consumeClick } = useCableDrag(bay, {
    onDrop,
    onLongPress: (tag) => openUnplug(tag),
  });

  const pressCandidate = function (event: PointerEvent, tag: GenreTag) {
    searchPressed.value = tag;
    press(event, tag.tag, true);
  };

  const onTagClick = function (tag: string) {
    if (!consumeClick()) selectTag(tag);
  };

  // with a tag picked, tapping a genre it does not feed moves the tag there
  const onGenreClick = function (entry: FanOutGenre) {
    const picked = selection.value;
    const key = String(entry.genre.genre_id);
    const tag = tags.value.find((row) => row.tag === picked?.id);
    if (
      picked?.kind === "tag" &&
      tag &&
      canUnplug(tag, genreId.value) &&
      !tag.genres.some((g) => String(g.genre_id) === key)
    ) {
      openUnplug(tag.tag, key);
      return;
    }
    plugCandidate.value = null;
    selection.value = picked?.id === key ? null : { kind: "genre", id: key };
  };

  const openGenre = (id: string) =>
    router.push({
      name: "genre",
      params: { provider: genre().provider, itemId: id },
    });

  const plugIn = async function (keepCurrent: boolean) {
    const candidate = plugCandidate.value;
    if (!candidate) return;
    if (isGenreName(candidate)) {
      toast.error(t("genre_manage.map_tag_is_genre", { tag: candidate.tag }));
      return;
    }
    const ids = keepCurrent
      ? [...candidate.genres.map((g) => g.genre_id), genreId.value]
      : [genreId.value];
    try {
      await api.mapGenreTag(candidate.tag, ids);
      toast.success(t("genre_manage.patchbay_plugged", { tag: candidate.tag }));
      await refresh();
    } catch {
      toast.error(t("genre_manage.patchbay_plug_failed"));
    }
  };

  return {
    selection,
    plugCandidate,
    barMode,
    selectionCanUnplug,
    unplugOpen,
    unplugTag,
    unplugTargetId,
    drag,
    press,
    pressCandidate,
    selectTag,
    clearSelection,
    openUnplug,
    onTagClick,
    onGenreClick,
    openGenre,
    plugIn,
    refresh,
  };
};
