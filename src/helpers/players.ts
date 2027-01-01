// Shared helpers that decide which players this device owns, how players are
// named and which of them may be shown in the UI.
import {
  DEVICE_TYPE_ICONS,
  getLucideIcon,
  PLAYER_ICON_FALLBACK,
} from "@/helpers/icon";
import { truncateString } from "@/helpers/utils";
import { api } from "@/plugins/api";
import { getDeviceInfo, getDeviceName } from "@/plugins/api/helpers";
import {
  ChannelLayout,
  PlaybackState,
  Player,
  PlayerFeature,
  PlayerSource,
  PlayerType,
  ProtocolRole,
  User,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { webPlayer } from "@/plugins/web_player";
import type { Component } from "vue";

export { isPlayerGrouped } from "@/helpers/player_grouping";

// the active output of a player that plays through its own protocol
const NATIVE_OUTPUT_PROTOCOL = "native";

// the translation of every setup reason the server can give
const SETUP_REASON_LABELS: Record<string, string> = {
  pairing_required: "settings.setup_reason.pairing_required",
  password_required: "settings.setup_reason.password_required",
  // a player whose provider is not there is described like any other unavailable one
  provider_not_installed: "settings.player_not_available",
};

// the layouts of a multi-channel player that go by a name rather than by their numbers
const CHANNEL_LAYOUT_LABELS: Partial<Record<ChannelLayout, string>> = {
  [ChannelLayout.STEREO]: "channel_layout.stereo",
  [ChannelLayout.LAYOUT_1_1]: "channel_layout.speaker_with_subwoofer",
  [ChannelLayout.LAYOUT_2_1]: "channel_layout.stereo_with_subwoofer",
};

// the layout a player shows: a 2.1 player is a stereo pair or one stereo speaker, each with
// a subwoofer
const PLAYER_CHANNEL_LAYOUT_LABELS: Partial<Record<ChannelLayout, string>> = {
  ...CHANNEL_LAYOUT_LABELS,
  [ChannelLayout.LAYOUT_2_1]: "player_channel_layout.stereo_with_subwoofer",
};

/**
 * Return the player that goes by the given id: the player with that id, or else
 * the player that was known under it before, such as one another player was
 * merged into.
 */
export const resolvePlayer = function (playerId: string): Player | undefined {
  return (
    api.players[playerId] ??
    Object.values(api.players).find((player) =>
      player.legacy_ids.includes(playerId),
    )
  );
};

/**
 * Check if the player is (or streams to) the built-in player of this device.
 */
export const isBuiltinPlayer = function (
  player: Pick<Player, "player_id" | "output_protocols">,
): boolean {
  return (
    player.player_id === webPlayer.player_id ||
    player.player_id === store.companionPlayerId ||
    player.output_protocols.some(
      (x) =>
        x.output_protocol_id === webPlayer.player_id ||
        x.output_protocol_id === store.companionPlayerId,
    )
  );
};

/**
 * Return the name to show for the player during playback.
 *
 * The built-in player of this device is shown as "This device"; settings show
 * the player's real name instead.
 */
export const getPlayerDisplayName = function (
  player: Pick<Player, "player_id" | "name" | "output_protocols">,
): string {
  return isBuiltinPlayer(player) ? $t("this_device") : player.name;
};

/**
 * Return the icon to show for the player in menus.
 *
 * The built-in player of this device keeps its form-factor icon until the user
 * picks another one.
 */
export const getPlayerIcon = function (
  player: Pick<Player, "player_id" | "icon" | "output_protocols">,
): Component | undefined {
  if (
    isBuiltinPlayer(player) &&
    (!player.icon || player.icon === PLAYER_ICON_FALLBACK)
  ) {
    return DEVICE_TYPE_ICONS[store.deviceType];
  }
  return getLucideIcon(player.icon) ?? getLucideIcon(PLAYER_ICON_FALLBACK);
};

/**
 * Return the display name of the player, truncated to the given length and
 * suffixed with "+N" when N other players are synced to it.
 */
export const getPlayerName = function (player: Player, truncate = 26) {
  if (!player) return "";
  const syncedCount = getSyncedPlayerCount(player);
  const name = getPlayerDisplayName(player);
  if (syncedCount) {
    return `${truncateString(name, truncate - 3)} +${syncedCount}`;
  }
  return truncateString(name, truncate);
};

/**
 * Return the number of other available players synced to the player, or 0
 * for a group player.
 */
export const getSyncedPlayerCount = function (player: Player) {
  if (player.type == PlayerType.GROUP) return 0;
  return player.group_members.filter(
    (x) => api.players[x]?.available && x != player.player_id,
  ).length;
};

/**
 * Return the name the built-in web player registers with, such as
 * "Marcel's Mac (Chrome)", or "Marcel's iPhone (App)" for an installed app.
 * Falls back to getDeviceName() when the owner is unknown.
 */
export const getWebPlayerName = function (owner?: User): string {
  if (!owner) return getDeviceName();
  const { browser, device, isPwa } = getDeviceInfo();
  const ownerName = (owner.display_name?.trim() || owner.username).split(
    /\s+/,
  )[0];
  return $t("web_player_name", {
    owner: ownerName,
    device,
    client: isPwa ? "App" : browser,
  });
};

export const isPlayerActive = function (player: Player): boolean {
  return (
    player.playback_state === PlaybackState.PLAYING ||
    player.playback_state === PlaybackState.PAUSED
  );
};

/**
 * Return the id of the player or group player this player plays along with:
 * the group player it is a member of, or else the player it is synced to.
 */
export const getGroupedWithPlayerId = function (
  player: Pick<Player, "active_group" | "synced_to">,
): string | undefined {
  return player.active_group || player.synced_to || undefined;
};

/**
 * Return "Grouped with <name>" for a player that plays along with a group player
 * or another player, or undefined when it does not or that player is unknown.
 */
export const getGroupedWithLabel = function (
  player: Pick<Player, "active_group" | "synced_to">,
): string | undefined {
  const groupedWithId = getGroupedWithPlayerId(player);
  const groupedWith = groupedWithId ? api.players[groupedWithId] : undefined;
  return groupedWith
    ? $t("grouped_with", { name: getPlayerDisplayName(groupedWith) })
    : undefined;
};

/**
 * Check if the player may be shown to the user as a playback target.
 *
 * Players that cannot play audio, such as lights, screens and controllers, are
 * never shown. Set allowGroupChilds to also include players that are synced to
 * or part of a group, allowNeedsSetup to include players that still need to be
 * set up, and allowSources to include capture-only audio input devices.
 */
export const playerVisible = function (
  player: Player,
  allowGroupChilds = false,
  allowNeedsSetup = false,
  allowSources = false,
): boolean {
  // perform some basic checks if we may use/show the player
  if (!player.enabled) return false;
  // Only players that can play audio are playback targets. A capture-only
  // device renders nothing: list it only where it is presented as an audio
  // input (opt-in via allowSources).
  if (
    !canPlayAudio(player) &&
    !(player.type === PlayerType.SOURCE && allowSources)
  ) {
    return false;
  }
  if (getGroupedWithPlayerId(player) && !allowGroupChilds) return false;
  // A player that needs setup is serialized as unavailable. Only surface it
  // (dimmed, with a "Setup required" affordance) where a click launches its
  // setup flow (opt-in via allowNeedsSetup); elsewhere a click would select or
  // play the player, so an unusable needs_setup player must stay hidden.
  if (!player.available && !(player.needs_setup && allowNeedsSetup)) {
    return false;
  }
  if (isBuiltinPlayer(player)) {
    return true;
  }
  // Audio inputs are hidden by default, so keep one that needs setup listed
  // where its setup can start.
  if (
    player.hide_in_ui &&
    !(
      player.type === PlayerType.SOURCE &&
      player.needs_setup &&
      allowNeedsSetup
    )
  ) {
    return false;
  }
  return inPlayerFilter(player);
};

/**
 * Check if the player is one the current user is limited to. A user without a
 * player filter is not limited.
 *
 * The backend applies the filter for non-admin users, but for admin users we
 * need to filter here as well.
 */
const inPlayerFilter = function (player: Player): boolean {
  const playerFilter = store.currentUser?.player_filter;
  if (!playerFilter?.length) return true;
  // the filter of this session can still name an id the player had before a merge
  return playerFilter.some(
    (playerId) =>
      playerId === player.player_id || player.legacy_ids.includes(playerId),
  );
};

/**
 * Check if the player is unavailable.
 *
 * A needs_setup player is also serialized as unavailable, but it has its own
 * "Start Setup" CTA, so it does not count as unavailable here - see the
 * matching note on playerVisible function.
 */
export const isPlayerUnavailable = function (
  player: Player | null | undefined,
): boolean {
  return !(player?.available ?? false) && !(player?.needs_setup ?? false);
};

/**
 * Return why the player needs setup or can not play at all, such as "Pairing
 * required", or undefined when it gave no reason this frontend knows.
 */
export const getPlayerSetupReason = function (
  player: Pick<Player, "setup_reason"> | null | undefined,
): string | undefined {
  const label = player?.setup_reason
    ? SETUP_REASON_LABELS[player.setup_reason]
    : undefined;
  return label ? $t(label) : undefined;
};

/**
 * Check if the player may become the active playback target.
 *
 * Only players that can play audio can be selected: lights, screens, controllers
 * and capture-only audio inputs never render audio.
 */
export const isSelectablePlayer = function (
  player: Player | null | undefined,
): boolean {
  return Boolean(
    player?.enabled &&
    player.available &&
    !player.needs_setup &&
    canPlayAudio(player),
  );
};

/**
 * Return the name of the protocol an app Music Assistant did not start plays on
 * the player, such as "Chromecast", or undefined when no such app plays or the
 * name of its source already says so.
 */
export const getAppProtocolName = function (
  player: Player,
): string | undefined {
  const source = player.source_list.find(
    (x) => x.id === player.active_source && x.passive,
  );
  if (!source) return undefined;
  if (
    player.active_output_protocol &&
    player.active_output_protocol !== NATIVE_OUTPUT_PROTOCOL
  )
    return undefined;
  // native playback marks the own protocol active; an app always plays on an audio protocol
  const protocol = player.protocols.find(
    (x) => x.active && x.role === ProtocolRole.AUDIO,
  );
  const name = protocol && api.providerManifests[protocol.domain]?.name;
  return name && name !== source.name ? name : undefined;
};

/**
 * Return the name to show for a source of the player: its own name, followed by
 * the protocol it plays on when an app Music Assistant did not start plays it.
 */
export const getSourceLabel = function (
  player: Player,
  source: PlayerSource,
): string {
  const protocolName =
    source.id === player.active_source ? getAppProtocolName(player) : undefined;
  return protocolName ? `${source.name} • ${protocolName}` : source.name;
};

/**
 * Check if the player may be offered as a member in the group settings.
 *
 * The settings list hidden players, so a hidden player stays pickable there.
 * Private players are the exception, because they belong to someone else's
 * device or to the server itself: those only show up once unhidden.
 */
export const groupSettingsMemberVisible = function (player: Player): boolean {
  return isBuiltinPlayer(player) || !(player.hide_in_ui && player.private);
};

/**
 * Check if hiding the player is up to the user. An audio input is always
 * hidden.
 */
export const canHidePlayer = function (player?: Player): boolean {
  return !!player && player.type !== PlayerType.SOURCE;
};

/**
 * Check if the player is shown in the quick group controls.
 *
 * A member is always shown, so it can be removed. A hidden player, or one
 * outside the player filter of the user, is not offered to add, except the
 * player of this device.
 */
export const groupControlsMemberVisible = function (
  player: Player,
  isMember: boolean,
): boolean {
  return (
    isMember ||
    isBuiltinPlayer(player) ||
    (!player.hide_in_ui && inPlayerFilter(player))
  );
};

/**
 * Check if the player can take part in grouping.
 *
 * Capture-only devices (audio inputs, or a player of an unknown type) render
 * nothing, so they are never offered as a group member. Neither is a player
 * whose grouping is locked: the server does not add it to any group.
 */
export const canBeGroupMember = function (player: Player): boolean {
  return (
    player.type !== PlayerType.UNKNOWN &&
    player.type !== PlayerType.SOURCE &&
    !player.grouping_locked
  );
};

/**
 * Check if the player renders a now-playing view instead of audio.
 *
 * Visualizers and metadata-only displays are both screens to the user, so the
 * group pickers offer them as one category.
 */
export const isScreenPlayer = function (player: Pick<Player, "type">): boolean {
  return (
    player.type === PlayerType.VISUALIZER || player.type === PlayerType.DISPLAY
  );
};

/**
 * Whether the player is a speaker, or a set of speakers that plays as one.
 *
 * Both lead a sync group of other players the same way.
 */
export const isSpeakerPlayer = function (player?: Player): boolean {
  return (
    player?.type === PlayerType.PLAYER ||
    player?.type === PlayerType.MULTI_CHANNEL
  );
};

/**
 * Whether the player can play audio: a speaker, a set of speakers or a group of players.
 */
export const canPlayAudio = function (player?: Player): boolean {
  return isSpeakerPlayer(player) || player?.type === PlayerType.GROUP;
};

// the space after the dot does not break, so a wrapped line never ends on the dot
export const LABEL_SEPARATOR = " \u00b7\u00a0";

/**
 * The type of a player as text, with the layout of its speakers when it has one.
 */
export const getPlayerTypeLabel = function (player: Player): string {
  const typeLabel = $t(`player_type.${player.type}`);
  const layout = player.channel_layout;
  if (!layout || layout === ChannelLayout.UNKNOWN) return typeLabel;
  const label = PLAYER_CHANNEL_LAYOUT_LABELS[layout];
  return `${typeLabel}${LABEL_SEPARATOR}${label ? $t(label) : layout}`;
};

/**
 * A layout to make a multi-channel player of as text, named by the speakers it takes, such
 * as "Stereo pair" or "5.1".
 */
export const getChannelLayoutLabel = function (layout: ChannelLayout): string {
  const label = CHANNEL_LAYOUT_LABELS[layout];
  return label ? $t(label) : layout;
};

export const canEditPlayerGroup = function (player: Player): boolean {
  return (
    player.supported_features.includes(PlayerFeature.SET_MEMBERS) &&
    (player.can_group_with.length > 0 ||
      player.group_members.some(
        (playerId) =>
          playerId !== player.player_id &&
          !player.static_group_members.includes(playerId),
      ))
  );
};

export const getPlayerGroupMemberCount = function (player: Player): number {
  const childCount = new Set(
    player.group_members.filter((playerId) => playerId !== player.player_id),
  ).size;
  return player.type === PlayerType.GROUP ? childCount : childCount + 1;
};
