import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { handlePlayBtnClick } from "@/helpers/media_item_actions";
import { wrapYear } from "@/helpers/statistics_wrap";
import api from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { itemIsAvailable } from "@/plugins/api/helpers";
import {
  MediaType,
  type Playlist,
  type StatisticsSeasonalWrap,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import {
  computed,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from "vue";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";

// the music source every user can keep playlists in
const BUILTIN_PROVIDER = "builtin";

const { wrap: heldWrap, open, months } = useSeasonalWrap();
// module level, as the dialog drops its slides when it closes
const saving = ref(false);
const playlist = shallowRef<Playlist>();
// a saved playlist belongs to one wrap: another user's or the next one starts without
watch(
  () => heldWrap.value?.summary.period,
  () => (playlist.value = undefined),
  { flush: "sync" },
);

/**
 * The mix of a seasonal wrap: its top tracks that can be played.
 *
 * `play` plays the mix like any play button. `save` saves it as a playlist
 * named after the wrap's months and the year it ends in; `saving` is true while
 * that is under way and `playlist` holds the saved playlist, which `openPlaylist`
 * opens. Both outlast the dialog, so a reopened wrap still offers its playlist.
 */
export function useSeasonalWrapMix(
  wrap: MaybeRefOrGetter<StatisticsSeasonalWrap>,
) {
  const router = useRouter();

  const tracks = computed(() =>
    toValue(wrap)
      .top_tracks.map((entry) => entry.item)
      .filter(itemIsAvailable),
  );

  function play(event: MouseEvent): void {
    handlePlayBtnClick(tracks.value, event.clientX, event.clientY);
  }

  async function save(): Promise<void> {
    saving.value = true;
    const uris = tracks.value.map((track) => track.uri);
    try {
      const created = await api.createPlaylist(
        $t("statistics_wrap_playlist_name", {
          months: months.value,
          year: wrapYear(toValue(wrap).summary),
        }),
        BUILTIN_PROVIDER,
        [MediaType.TRACK],
      );
      await api.addPlaylistTracks(created.item_id, uris);
      playlist.value = created;
      toast.success($t("playlist_created"));
    } catch (error) {
      // a refused command already got its toast from the api
      if (!(error instanceof ApiCommandError)) {
        toast.error($t("statistics_wrap_save_failed"));
      }
    } finally {
      saving.value = false;
    }
  }

  function openPlaylist(saved: Playlist): void {
    open.value = false;
    router.push({
      name: "playlist",
      params: { itemId: saved.item_id, provider: saved.provider },
    });
  }

  return { tracks, saving, playlist, play, save, openPlaylist };
}
