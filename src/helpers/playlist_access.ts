import { SMART_PLAYLIST_PROVIDER_DOMAIN } from "@/components/smart_playlist/constants";
import {
  type MediaItemTypeOrItemMapping,
  MediaType,
  type Playlist,
  type PlaylistAccess,
  type ProviderInstance,
  ProviderSharing,
  type User,
} from "@/plugins/api/interfaces";
import {
  accessAllows,
  mayWriteToSource,
  servesNobody,
} from "./provider_access";

const PLAYLIST_SHARING_HINT_TRANSLATION_KEYS: Record<ProviderSharing, string> =
  {
    [ProviderSharing.PRIVATE]: "playlist_access.hints.private",
    [ProviderSharing.SELECTED]: "playlist_access.hints.selected",
    [ProviderSharing.MEMBERS]: "playlist_access.hints.members",
    [ProviderSharing.EVERYONE]: "playlist_access.hints.everyone",
  };

/** The translation key explaining who can see a playlist with this access. */
export const getPlaylistSharingHintTranslationKey = (
  access: PlaylistAccess,
) => {
  if (servesNobody(access)) return "playlist_access.hints.nobody";
  if (access.owner === null && access.sharing === ProviderSharing.SELECTED)
    return "playlist_access.hints.selected_no_owner";
  return PLAYLIST_SHARING_HINT_TRANSLATION_KEYS[access.sharing];
};

/** Whether the playlist is a smart playlist, whose contents follow its rules. */
export const isSmartPlaylist = (playlist: Playlist) =>
  playlist.provider_mappings.some(
    (m) => m.provider_domain === SMART_PLAYLIST_PROVIDER_DOMAIN,
  );

/** Whether the playlist is one Music Assistant keeps itself: only those carry an access record. */
export const isMusicAssistantPlaylist = (playlist: Playlist) =>
  isSmartPlaylist(playlist) ||
  playlist.provider_mappings.some((m) => m.provider_domain === "builtin");

/**
 * Whether the user may change who owns and sees the playlist: a library
 * manager, or its owner. Only the library playlist holds the access record.
 */
export const canSharePlaylist = (
  playlist: Playlist,
  user: User | undefined,
  managesLibrary: boolean,
) =>
  playlist.provider === "library" &&
  isMusicAssistantPlaylist(playlist) &&
  (managesLibrary ||
    (user !== undefined && playlist.access?.owner === user.user_id));

/**
 * Whether the user may change the playlist itself, like its details or its
 * place in the library: everyone without a record, else the owner or a library
 * manager.
 */
export const canManagePlaylist = (
  playlist: Playlist,
  user: User | undefined,
  managesLibrary: boolean,
) =>
  // a summary from a listing leaves out a missing record instead of sending null
  playlist.access == null ||
  managesLibrary ||
  // without a signed-in user nobody holds the rights a record grants
  (user !== undefined && playlist.access.owner === user.user_id);

/**
 * Whether the user may change what the playlist holds, like the rules of a
 * smart playlist: whoever may manage it, and anyone it is shared with when
 * collaborative.
 */
export const canEditPlaylistContents = (
  playlist: Playlist,
  user: User | undefined,
  managesLibrary: boolean,
) => {
  if (canManagePlaylist(playlist, user, managesLibrary)) return true;
  const access = playlist.access;
  return (
    access != null &&
    access.collaborative &&
    user !== undefined &&
    accessAllows(access, user)
  );
};

/**
 * Whether the user may add and remove items: an editable playlist whose
 * contents the user may change, on a music source the user may write to.
 *
 * @param sources - The sources the user may see, by instance id.
 */
export const canEditPlaylistItems = (
  playlist: Playlist,
  user: User | undefined,
  managesLibrary: boolean,
  sources: Record<string, ProviderInstance>,
) =>
  playlist.is_editable &&
  canEditPlaylistContents(playlist, user, managesLibrary) &&
  (isMusicAssistantPlaylist(playlist) ||
    mayWriteToPlaylistSource(playlist, user, sources));

/**
 * Whether the user may change the order of the playlist's items: a library
 * playlist the user may edit, on a provider that can store a new order. The
 * server picks one of the available mappings, so every one of them must.
 *
 * @param sources - The sources the user may see, by instance id.
 */
export const canReorderPlaylistItems = (
  playlist: Playlist,
  user: User | undefined,
  managesLibrary: boolean,
  sources: Record<string, ProviderInstance>,
  supportsMove: (providerInstance: string) => boolean,
) => {
  if (playlist.provider !== "library" || playlist.is_dynamic) return false;
  if (!canEditPlaylistItems(playlist, user, managesLibrary, sources))
    return false;
  const mappings = playlist.provider_mappings.filter((m) => m.available);
  return (
    mappings.length > 0 &&
    mappings.every((m) => supportsMove(m.provider_instance))
  );
};

// the media types a playlist can hold
const PLAYLIST_ITEM_TYPES = [
  MediaType.TRACK,
  MediaType.ALBUM,
  MediaType.RADIO,
  MediaType.PODCAST_EPISODE,
  MediaType.AUDIOBOOK,
];

/** Whether an item is of a type a playlist can hold. */
export const canAddToPlaylist = (item: MediaItemTypeOrItemMapping) =>
  PLAYLIST_ITEM_TYPES.includes(item.media_type);

// the server writes through a mapping on a source the user may write to, so
// one such mapping is enough; it only looks at the sources that have the
// playlist in their library when there are any
const mayWriteToPlaylistSource = (
  playlist: Playlist,
  user: User | undefined,
  sources: Record<string, ProviderInstance>,
) => {
  const held = playlist.provider_mappings.filter((m) => m.in_library);
  const mappings = held.length ? held : playlist.provider_mappings;
  return mappings.some(
    (m) => m.available && mayWriteToSource(sources[m.provider_instance], user),
  );
};
