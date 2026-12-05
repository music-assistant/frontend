// The click behaviour configured on the queue controller, so every client resolves
// it the same way, and a reactive view of it for the lists that adapt to it.
import { api } from "@/plugins/api";
import {
  MediaItemTypeOrItemMapping,
  MediaType,
  Scope,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { effectScope, reactive, watch } from "vue";

// the click-action value that plays the item instead of opening it
const CLICK_ACTION_PLAY = "play";

// media types for which clicking the item itself is configurable
const CLICK_ACTION_CONFIG_KEYS: Partial<Record<MediaType, string>> = {
  [MediaType.ARTIST]: "default_click_action_artist",
  [MediaType.ALBUM]: "default_click_action_album",
  [MediaType.PLAYLIST]: "default_click_action_playlist",
  [MediaType.TRACK]: "default_click_action_track",
  [MediaType.GENRE]: "default_click_action_genre",
  [MediaType.RADIO]: "default_click_action_radio",
  [MediaType.PODCAST_EPISODE]: "default_click_action_podcast_episode",
};

const clickActions = reactive<Partial<Record<MediaType, string>>>({});
let watching = false;

/**
 * Whether clicking this item plays it instead of opening its details view.
 * Reactive, for templates and computed properties.
 */
export function clickPlaysItem(item: MediaItemTypeOrItemMapping): boolean {
  watchClickActions();
  return (
    item.is_playable && clickActions[item.media_type] === CLICK_ACTION_PLAY
  );
}

/**
 * Whether clicking this item plays it, read from the server when not known yet.
 * For click handlers, which must not act on a value that is still loading.
 */
export async function resolveClickPlaysItem(
  item: MediaItemTypeOrItemMapping,
): Promise<boolean> {
  if (!(item.media_type in CLICK_ACTION_CONFIG_KEYS) || !item.is_playable) {
    return false;
  }
  return (await loadClickAction(item.media_type)) === CLICK_ACTION_PLAY;
}

/**
 * Read one of the click-behaviour settings from the queue controller.
 *
 * Returns undefined when the setting can not be read, so the caller keeps
 * its default behaviour.
 */
export const readClickSetting = async function (
  key: string,
): Promise<string | undefined> {
  // the defaults apply to a role that may not read the core settings
  if (!canReadCoreConfig()) return undefined;
  try {
    const value = await api.getCoreConfigValue("player_queues", key);
    return typeof value === "string" ? value : undefined;
  } catch (err) {
    console.error("[clickActions] failed to read setting '%s'", key, err);
    return undefined;
  }
};

/** Load the click actions once and again whenever the core config may have changed. */
function watchClickActions() {
  if (watching) return;
  watching = true;
  // detached, so the first component to ask does not stop it when it unmounts
  effectScope(true).run(() =>
    watch(
      // the scope decides whether the settings can be read at all
      [api.coreConfigVersion, () => canReadCoreConfig()],
      () => {
        for (const mediaType of Object.keys(
          CLICK_ACTION_CONFIG_KEYS,
        ) as MediaType[]) {
          loadClickAction(mediaType);
        }
      },
      { immediate: true },
    ),
  );
}

function canReadCoreConfig(): boolean {
  return authManager.hasScope(Scope.CONFIG_CORE_READ);
}

/** Read the click action of a media type into the reactive state. */
async function loadClickAction(mediaType: MediaType) {
  const value = await readClickSetting(CLICK_ACTION_CONFIG_KEYS[mediaType]!);
  clickActions[mediaType] = value;
  return value;
}
