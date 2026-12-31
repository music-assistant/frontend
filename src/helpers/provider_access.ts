import { isSystemUser } from "@/helpers/users";
import {
  type AccessRecord,
  type ProviderAccess,
  type ProviderConfig,
  type ProviderInstance,
  type ProviderManifest,
  type ProviderMapping,
  ProviderSharing,
  ProviderType,
  SharedPlayback,
  type User,
  UserRole,
  type UserSummary,
} from "@/plugins/api/interfaces";

const PROVIDER_SHARING_TRANSLATION_KEYS: Record<ProviderSharing, string> = {
  [ProviderSharing.PRIVATE]: "settings.source_access.options.private",
  [ProviderSharing.SELECTED]: "settings.source_access.options.selected",
  [ProviderSharing.MEMBERS]: "settings.source_access.options.members",
  [ProviderSharing.EVERYONE]: "settings.source_access.options.everyone",
};

const PROVIDER_SHARING_HINT_TRANSLATION_KEYS: Record<ProviderSharing, string> =
  {
    [ProviderSharing.PRIVATE]: "settings.source_access.hints.private",
    [ProviderSharing.SELECTED]: "settings.source_access.hints.selected",
    [ProviderSharing.MEMBERS]: "settings.source_access.hints.members",
    [ProviderSharing.EVERYONE]: "settings.source_access.hints.everyone",
  };

const SHARED_PLAYBACK_TRANSLATION_KEYS: Record<SharedPlayback, string> = {
  [SharedPlayback.NEVER]:
    "settings.source_access.shared_playback_options.never",
  [SharedPlayback.WITHOUT_OWN]:
    "settings.source_access.shared_playback_options.without_own",
  [SharedPlayback.WHEN_BUSY]:
    "settings.source_access.shared_playback_options.when_busy",
};

const SHARED_PLAYBACK_HINT_TRANSLATION_KEYS: Record<SharedPlayback, string> = {
  [SharedPlayback.NEVER]: "settings.source_access.shared_playback_hints.never",
  [SharedPlayback.WITHOUT_OWN]:
    "settings.source_access.shared_playback_hints.without_own",
  [SharedPlayback.WHEN_BUSY]:
    "settings.source_access.shared_playback_hints.when_busy",
};

/** Whether the given user may use what the access record guards, read the way the server does. */
export const accessAllows = (
  access: AccessRecord | null,
  user: User,
): boolean => {
  if (access === null) return true;
  if (access.owner === user.user_id) return true;
  if (access.sharing === ProviderSharing.EVERYONE) return true;
  if (access.sharing === ProviderSharing.MEMBERS)
    return user.role !== UserRole.GUEST;
  if (access.sharing === ProviderSharing.SELECTED)
    return access.shared_users.includes(user.user_id);
  return false;
};

/**
 * The access a music source has, with a missing record read the way the
 * server does: a household source available to everyone.
 */
export const effectiveProviderAccess = (
  access: ProviderAccess | null,
): ProviderAccess =>
  access ?? {
    owner: null,
    sharing: ProviderSharing.EVERYONE,
    shared_users: [],
    shared_playback: SharedPlayback.WITHOUT_OWN,
  };

/**
 * Whether the owner and sharing of a provider instance can be set: only music
 * sources carry an access record, and a builtin one always serves everyone.
 */
export const hasConfigurableAccess = (
  config: ProviderConfig,
  manifest?: ProviderManifest,
) => config.type === ProviderType.MUSIC && manifest?.builtin === false;

/**
 * Whether a member may set up (and reconfigure) a music source of the provider
 * itself; a user who manages every music source may set up any provider.
 *
 * @param manifest - The manifest of the provider.
 */
export const isSelfServiceProvider = (manifest?: ProviderManifest) =>
  manifest?.self_service === true;

/** Whether the music source belongs to the given user. */
export const isOwnMusicSource = (
  config: ProviderConfig,
  userId: string | undefined,
) => userId !== undefined && config.access?.owner === userId;

/**
 * Whether the user may change what a music source holds: one of their own, or
 * one without an owner. Neither sharing nor a role gives that right.
 *
 * @param source - The source, undefined when the user may not see it.
 */
export const mayWriteToSource = (
  source: ProviderInstance | undefined,
  user: User | undefined,
) =>
  source !== undefined &&
  (source.owner == null || source.owner === user?.user_id);

/**
 * Whether the music sources that hold an item in their library let the user
 * remove it: one of them has to be a source the user may write to. An item no
 * visible source holds is left for the server to decide.
 *
 * @param mappings - The provider mappings of the item.
 * @param sources - The sources the user may see, by instance id.
 */
export const sourcesAllowLibraryRemoval = (
  mappings: ProviderMapping[],
  user: User | undefined,
  sources: Record<string, ProviderInstance>,
) => {
  const holders = mappings
    .filter((m) => m.in_library && m.provider_instance in sources)
    .map((m) => sources[m.provider_instance]);
  return (
    holders.length === 0 ||
    holders.some((source) => mayWriteToSource(source, user))
  );
};

/** How many music sources the given user owns. */
export const ownedMusicSourceCount = (
  configs: ProviderConfig[],
  userId: string | undefined,
) => configs.filter((config) => isOwnMusicSource(config, userId)).length;

/**
 * Whether nobody can use what this access record guards: it has no owner and
 * is private, or is shared with selected members while nobody is picked.
 */
export const servesNobody = (access: AccessRecord) =>
  access.owner === null &&
  (access.sharing === ProviderSharing.PRIVATE ||
    (access.sharing === ProviderSharing.SELECTED &&
      access.shared_users.length === 0));

/**
 * The translation key naming a sharing choice. Private sharing is named from
 * the viewer's side: as their own for the owner, as not shared for others.
 */
export const getProviderSharingTranslationKey = (
  sharing: ProviderSharing,
  ownedByViewer: boolean,
) =>
  sharing === ProviderSharing.PRIVATE && !ownedByViewer
    ? "settings.source_access.options.not_shared"
    : PROVIDER_SHARING_TRANSLATION_KEYS[sharing];

/**
 * The translation key explaining who can use a music source with this access.
 */
export const getProviderSharingHintTranslationKey = (access: AccessRecord) => {
  if (servesNobody(access)) return "settings.source_access.hints.nobody";
  if (access.owner === null && access.sharing === ProviderSharing.SELECTED)
    return "settings.source_access.hints.selected_no_owner";
  return PROVIDER_SHARING_HINT_TRANSLATION_KEYS[access.sharing];
};

/**
 * The choices for when others play from a music source. Keeping it to its
 * owner needs an owner, as nobody could play from it otherwise.
 *
 * @param hasOwner - Whether the source has an owner.
 */
export const sharedPlaybackOptions = (hasOwner: boolean) =>
  Object.values(SharedPlayback).filter(
    (option) => hasOwner || option !== SharedPlayback.NEVER,
  );

/** The translation key naming a choice for when others play from a source. */
export const getSharedPlaybackTranslationKey = (option: SharedPlayback) =>
  SHARED_PLAYBACK_TRANSLATION_KEYS[option];

/** The translation key explaining a choice for when others play from a source. */
export const getSharedPlaybackHintTranslationKey = (option: SharedPlayback) =>
  SHARED_PLAYBACK_HINT_TRANSLATION_KEYS[option];

/**
 * The users that may own a music source: every enabled member, so neither the
 * guests nor the Home Assistant system account.
 */
export const ownerCandidates = (users: User[]) =>
  users.filter(
    (user) =>
      user.enabled && user.role !== UserRole.GUEST && !isSystemUser(user),
  );

/**
 * The users a music source can be shared with, as the server lists them to a
 * member: every enabled user, including guest accounts. Sharing a source with
 * a guest does not make that guest eligible to own it.
 */
export const shareCandidates = (users: User[]) =>
  users.filter((user) => user.enabled);

/** The name a user is shown by. */
export const userDisplayName = (user: UserSummary) =>
  user.display_name || user.username;
