// What clicking a media item does, as each user chooses it in their preferences,
// and the play settings of the queue controller, so every client resolves those
// the same way.
import { api } from "@/plugins/api";
import {
  MediaItemTypeOrItemMapping,
  MediaType,
  Scope,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";

/** What clicking an item does: open its details view, or play it. */
export enum ClickAction {
  BROWSE = "browse",
  PLAY = "play",
}

export interface ClickActionPreference {
  mediaType: MediaType;
  // the user preference holding the choice, shared with the mobile app
  key: string;
  // what clicking does until the user chooses
  defaultAction: ClickAction;
}

/**
 * The media types for which each user chooses what clicking an item does, in
 * the order the settings show them.
 */
export const CLICK_ACTION_PREFERENCES: readonly ClickActionPreference[] = [
  {
    mediaType: MediaType.ARTIST,
    key: "click_action_artist",
    defaultAction: ClickAction.BROWSE,
  },
  {
    mediaType: MediaType.ALBUM,
    key: "click_action_album",
    defaultAction: ClickAction.BROWSE,
  },
  {
    mediaType: MediaType.PLAYLIST,
    key: "click_action_playlist",
    defaultAction: ClickAction.BROWSE,
  },
  {
    mediaType: MediaType.GENRE,
    key: "click_action_genre",
    defaultAction: ClickAction.BROWSE,
  },
  {
    mediaType: MediaType.TRACK,
    key: "click_action_track",
    defaultAction: ClickAction.PLAY,
  },
  {
    mediaType: MediaType.RADIO,
    key: "click_action_radio",
    defaultAction: ClickAction.PLAY,
  },
  {
    mediaType: MediaType.PODCAST_EPISODE,
    key: "click_action_podcast_episode",
    defaultAction: ClickAction.PLAY,
  },
];

/**
 * Whether clicking this item plays it instead of opening its details view.
 * Reactive, for templates and computed properties.
 */
export function clickPlaysItem(item: MediaItemTypeOrItemMapping): boolean {
  // an audio source (e.g. Spotify Connect, AirPlay) has no details view
  if (item.media_type === MediaType.AUDIO_SOURCE) return true;
  const preference = CLICK_ACTION_PREFERENCES.find(
    ({ mediaType }) => mediaType === item.media_type,
  );
  return (
    item.is_playable &&
    // a role that may not play keeps opening what it clicks
    authManager.hasScope(Scope.QUEUES_CONTROL) &&
    preference !== undefined &&
    userClickAction(preference) === ClickAction.PLAY
  );
}

/**
 * What clicking an item of the preference's media type does for the signed-in
 * user: their choice, else the default. Reactive.
 */
export function userClickAction(
  preference: ClickActionPreference,
): ClickAction {
  const value = store.currentUser?.preferences?.[preference.key];
  return Object.values(ClickAction).includes(value as ClickAction)
    ? (value as ClickAction)
    : preference.defaultAction;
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

function canReadCoreConfig(): boolean {
  return authManager.hasScope(Scope.CONFIG_CORE_READ);
}
