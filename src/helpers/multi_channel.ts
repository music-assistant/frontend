// Where the settings offer to combine speakers into a multi-channel player, and how the
// settings page of such a player shows each of its speakers. Which speakers can be
// combined is the server's call: it lists them per provider.
import type { ConfigEntryUI } from "@/helpers/config_entry_ui";
import { api } from "@/plugins/api";
import {
  ChannelLayout,
  type ConfigValueType,
  type OutputProtocol,
  type Player,
  type PlayerProtocolInfo,
  ProviderFeature,
  SpeakerChannel,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";

// the entries of a speaker of a multi-channel player: speaker_<number>_<field>
const SPEAKER_KEY = /^speaker_(\d+)_([a-z_]+)$/;
// the fields of a speaker; one with a state and a channel shows as a row of its own
const SPEAKER_STATE = "state";
const SPEAKER_CHANNEL = "channel_setting";
const SPEAKER_NAME = "display_name";
const SPEAKER_ONLINE = "online";
const SPEAKER_UNSUPPORTED = "unsupported";
// the separator of the channels in the value of a speaker that plays more than one
const CHANNEL_SEPARATOR = "||";
// the channels a layout can have, in the order they show; a stream has another order
const CHANNEL_ORDER: string[] = [
  SpeakerChannel.FRONT_LEFT,
  SpeakerChannel.FRONT_RIGHT,
  SpeakerChannel.FRONT_CENTER,
  SpeakerChannel.LFE,
  SpeakerChannel.SIDE_LEFT,
  SpeakerChannel.SIDE_RIGHT,
  SpeakerChannel.BACK_LEFT,
  SpeakerChannel.BACK_RIGHT,
];
// a set of fewer speakers is no multi-channel player
const MIN_SET_SPEAKERS = 2;
// the layouts that play from a stereo stream; the speakers of any other one are picked from
// a stream that carries every channel
const STEREO_LAYOUTS: ChannelLayout[] = [
  ChannelLayout.STEREO,
  ChannelLayout.LAYOUT_1_1,
  ChannelLayout.LAYOUT_2_1,
];
// the channels one speaker of a layout that plays from a stereo stream can play together
const STEREO_PAIR = [SpeakerChannel.FRONT_LEFT, SpeakerChannel.FRONT_RIGHT];
const SURROUND_PAIR = [SpeakerChannel.SIDE_LEFT, SpeakerChannel.SIDE_RIGHT];
const { FRONT_CENTER, LFE } = SpeakerChannel;
// the layouts of three channels or more, short names of a speaker that plays all of them
const NAMED_LAYOUTS: Partial<Record<ChannelLayout, SpeakerChannel[]>> = {
  [ChannelLayout.LAYOUT_2_1]: [...STEREO_PAIR, LFE],
  [ChannelLayout.LAYOUT_3_0]: [...STEREO_PAIR, FRONT_CENTER],
  [ChannelLayout.LAYOUT_3_1]: [...STEREO_PAIR, FRONT_CENTER, LFE],
  [ChannelLayout.LAYOUT_4_0]: [...STEREO_PAIR, ...SURROUND_PAIR],
  [ChannelLayout.LAYOUT_4_1]: [...STEREO_PAIR, LFE, ...SURROUND_PAIR],
  [ChannelLayout.LAYOUT_5_0]: [...STEREO_PAIR, FRONT_CENTER, ...SURROUND_PAIR],
  [ChannelLayout.LAYOUT_5_1]: [
    ...STEREO_PAIR,
    FRONT_CENTER,
    LFE,
    ...SURROUND_PAIR,
  ],
};

export interface MultiChannelSpeaker {
  // the number of the speaker in the entries of its player
  number: number;
  name: string;
  online: boolean;
  // connected, but its device no longer takes the channels it is on
  unsupported: boolean;
  // the entry that holds the channel the speaker plays
  channel?: ConfigEntryUI;
  // the entries to show for the speaker, in the order the server gave them
  entries: ConfigEntryUI[];
}

export interface SpeakerEntries {
  speakers: MultiChannelSpeaker[];
  // the entries that belong to no speaker
  others: ConfigEntryUI[];
}

export interface ChannelChange {
  entry: ConfigEntryUI;
  value: ConfigValueType;
}

// the player ids that can be a speaker of a new multi-channel player, by provider (instance)
export type MultiChannelCandidates = Record<string, readonly string[]>;

// the layouts a provider combines speakers into, each with its channels in order, as the
// server lists them
export type MultiChannelLayouts = Partial<
  Record<ChannelLayout, readonly SpeakerChannel[]>
>;

// the player id of the speaker on each channel of a multi-channel player to be
export type ChannelSpeakers = Partial<Record<SpeakerChannel, string>>;

// how many channels each speaker can play together, by its player id: one with 1, 2 and 6
// can not play 3, 4 or 5
export type SpeakerChannelCounts = Record<string, readonly number[]>;

// whether a speaker, by its player id, can be on these channels together, given in the order
// they show
export type CanPlayTogether = (
  playerId: string,
  channels: readonly SpeakerChannel[],
) => boolean;

// a place of a layout that is added to and taken from a multi-channel player as a whole
export type SpeakerPosition =
  "front" | "center" | "subwoofer" | "side" | "back";

// the channels of each position, in the order they show
export const POSITION_CHANNELS: Record<
  SpeakerPosition,
  readonly SpeakerChannel[]
> = {
  front: STEREO_PAIR,
  center: [SpeakerChannel.FRONT_CENTER],
  subwoofer: [SpeakerChannel.LFE],
  side: SURROUND_PAIR,
  back: [SpeakerChannel.BACK_LEFT, SpeakerChannel.BACK_RIGHT],
};

// the positions in the order they are offered to add
const ADD_ORDER: SpeakerPosition[] = [
  "center",
  "subwoofer",
  "side",
  "back",
  "front",
];

/** Whether a provider (instance) can combine its speakers into a multi-channel player. */
export const canCombineSpeakers = function (
  providerInstanceId: string,
): boolean {
  return !!api
    .getProvider(providerInstanceId)
    ?.supported_features.includes(ProviderFeature.CREATE_MULTI_CHANNEL_PLAYER);
};

/** The providers (instances) of the protocols of a player that can combine speakers. */
export const getCombiningProviders = function (
  player: Pick<Player, "protocols">,
): string[] {
  return [
    ...new Set(player.protocols.map((protocol) => protocol.provider)),
  ].filter(canCombineSpeakers);
};

/**
 * The protocol behind an output of a player that can start a multi-channel player: one of
 * a provider that combines speakers and lists the player as a candidate speaker. Undefined
 * for any other output.
 *
 * @param player The player the output belongs to.
 * @param output The output.
 * @param candidates The candidate speakers the server listed.
 */
export const getComposableProtocol = function (
  player: Pick<Player, "player_id" | "protocols">,
  output: Pick<OutputProtocol, "protocol_domain">,
  candidates: MultiChannelCandidates,
): PlayerProtocolInfo | undefined {
  // a player holds one protocol of each domain; the domain also finds the protocol of
  // the native output, whose id is "native" rather than that of its protocol
  const protocol = player.protocols.find(
    (candidate) => candidate.domain === output.protocol_domain,
  );
  return protocol &&
    canCombineSpeakers(protocol.provider) &&
    candidates[protocol.provider]?.includes(player.player_id)
    ? protocol
    : undefined;
};

/**
 * Whether an entry is the channel of a speaker of a multi-channel player.
 *
 * @param entry The entry.
 * @param entries Every entry of the settings of that player.
 */
export const isSpeakerChannelEntry = function (
  entry: Pick<ConfigEntryUI, "key" | "category">,
  entries: Pick<ConfigEntryUI, "key" | "category">[],
): boolean {
  const match = SPEAKER_KEY.exec(entry.key);
  if (match?.[2] !== SPEAKER_CHANNEL) return false;
  const sameProtocol = entries.filter((e) => e.category === entry.category);
  return getSpeakerNumbers(sameProtocol).has(Number(match[1]));
};

/**
 * The field of a speaker an entry of a multi-channel player holds, such as
 * "output_delay" for `speaker_1_output_delay`. Undefined for an entry of no speaker.
 */
export const getSpeakerField = function (key: string): string | undefined {
  return SPEAKER_KEY.exec(key)?.[2];
};

/**
 * A name for a player made of speakers: the words all their names start with, such as
 * "Studio" for "Studio left" and "Studio right". Empty when they share none.
 */
export const suggestMultiChannelName = function (...names: string[]): string {
  const [first = [], ...others] = names.map((name) => name.trim().split(/\s+/));
  const shared: string[] = [];
  for (const [index, word] of first.entries()) {
    const lower = word.toLocaleLowerCase();
    if (others.some((words) => words[index]?.toLocaleLowerCase() !== lower)) {
      break;
    }
    shared.push(word);
  }
  return shared.join(" ");
};

/**
 * The speakers on the channels after a speaker is picked on a channel. A speaker that can play
 * that channel together with the ones it has stays on those too. Any other one moves: the
 * speaker that was on that channel takes the one the moving speaker leaves, if it had one.
 *
 * @param speakers The speaker on each channel.
 * @param channel The channel the speaker is picked on.
 * @param playerId The player id of the speaker.
 * @param canPlayTogether Which channels one speaker can share; none when left out.
 */
export const assignChannelSpeaker = function (
  speakers: ChannelSpeakers,
  channel: SpeakerChannel,
  playerId: string,
  canPlayTogether: CanPlayTogether = () => false,
): ChannelSpeakers {
  const result = { ...speakers, [channel]: playerId };
  const left = getChannelsOf(speakers, playerId).filter(
    (candidate) => candidate !== channel,
  );
  if (
    left.length === 0 ||
    canPlayTogether(playerId, getChannelsOf(result, playerId))
  ) {
    return result;
  }
  for (const other of left) delete result[other];
  const replaced = speakers[channel];
  if (replaced !== undefined && replaced !== playerId) {
    const swapped = { ...result, [left[0]]: replaced };
    const channels = getChannelsOf(swapped, replaced);
    if (channels.length === 1 || canPlayTogether(replaced, channels)) {
      return swapped;
    }
  }
  return result;
};

/**
 * The speakers on the channels of another layout: each keeps the channels the layout has and
 * it can play there, and the speaker that has to stay takes the first free channel, else the
 * first one.
 *
 * @param speakers The speaker on each channel of the previous layout.
 * @param channels The channels of the new layout.
 * @param keep The player id of the speaker that has to stay.
 * @param canPlayTogether Which channels one speaker of the new layout can share; none when
 *   left out.
 */
export const changeChannelLayout = function (
  speakers: ChannelSpeakers,
  channels: readonly SpeakerChannel[],
  keep: string,
  canPlayTogether: CanPlayTogether = () => false,
): ChannelSpeakers {
  const result: ChannelSpeakers = {};
  for (const channel of channels) {
    const speaker = speakers[channel];
    if (speaker === undefined) continue;
    const taken = getChannelsOf(result, speaker);
    if (taken.length === 0 || canPlayTogether(speaker, [...taken, channel])) {
      result[channel] = speaker;
    }
  }
  if (!Object.values(result).includes(keep)) {
    const free = channels.find((channel) => result[channel] === undefined);
    result[free ?? channels[0]] = keep;
  }
  return result;
};

/** The channels a speaker is on, in the order they show. */
export const getChannelsOf = function (
  speakers: ChannelSpeakers,
  playerId: string,
): SpeakerChannel[] {
  return sortChannels(
    (Object.keys(speakers) as SpeakerChannel[]).filter(
      (channel) => speakers[channel] === playerId,
    ),
  );
};

/**
 * The channels of each speaker by its player id, as the server takes them: one channel, or a
 * list for a speaker that plays more than one.
 *
 * @param speakers The speaker on each channel.
 */
export const getSpeakerMembers = function (
  speakers: ChannelSpeakers,
): Record<string, SpeakerChannel | SpeakerChannel[]> {
  const members: Record<string, SpeakerChannel | SpeakerChannel[]> = {};
  // the server numbers the speakers in this order
  for (const channel of sortChannels(
    Object.keys(speakers) as SpeakerChannel[],
  )) {
    const playerId = speakers[channel];
    if (playerId === undefined || playerId in members) continue;
    const channels = getChannelsOf(speakers, playerId);
    members[playerId] = channels.length === 1 ? channels[0] : channels;
  }
  return members;
};

/** Whether the speakers of a layout play from a stream that carries more than stereo. */
export const isWideLayout = function (layout: ChannelLayout): boolean {
  return !STEREO_LAYOUTS.includes(layout) && layout !== ChannelLayout.UNKNOWN;
};

/** Whether a provider offers a layout wider than a stereo pair with a subwoofer. */
export const hasWideLayout = function (layouts: MultiChannelLayouts): boolean {
  return (Object.keys(layouts) as ChannelLayout[]).some(isWideLayout);
};

/**
 * Whether one speaker of a layout can play these channels: a single one, any of a wide layout,
 * or left and right of a stereo pair with a subwoofer. Whether the device takes that many
 * channels is up to the server.
 *
 * @param layout The layout.
 * @param channels The channels of the speaker, in the order it plays them.
 */
export const canHoldChannels = function (
  layout: ChannelLayout,
  channels: readonly SpeakerChannel[],
): boolean {
  if (channels.length === 1 || isWideLayout(layout)) return true;
  return (
    layout === ChannelLayout.LAYOUT_2_1 &&
    channels.length === STEREO_PAIR.length &&
    channels.every((channel, index) => channel === STEREO_PAIR[index])
  );
};

/**
 * The channels a speaker plays as one text, such as "Center + Subwoofer". More than two that
 * make up a layout go by its name, such as "5.1".
 */
export const getChannelsLabel = function (
  channels: readonly SpeakerChannel[],
): string {
  const layout = findLayout(NAMED_LAYOUTS, channels);
  if (layout) return layout;
  return channels
    .map((channel) =>
      CHANNEL_ORDER.includes(channel)
        ? $t(`settings.multi_channel.channels.${channel}`)
        : channel,
    )
    .join(" + ");
};

/**
 * The translation key that names a channel of a layout where a multi-channel player is made.
 * The only speaker beside a subwoofer is named a speaker, not a channel.
 *
 * @param channels The channels of the layout.
 * @param channel The channel to name.
 */
export const getLayoutChannelLabelKey = function (
  channels: readonly SpeakerChannel[],
  channel: SpeakerChannel,
): string {
  // the server decides whether that speaker plays left and right or the center
  const mains = channels.filter((other) => other !== SpeakerChannel.LFE);
  const onlyCenter =
    mains.length === 1 && mains[0] === SpeakerChannel.FRONT_CENTER;
  return onlyCenter && channel === SpeakerChannel.FRONT_CENTER
    ? "settings.multi_channel.main_speaker"
    : `settings.multi_channel.channels.${channel}`;
};

/**
 * The positions a multi-channel player can take speakers on: those that make up one of the
 * layouts of its provider together with the channels it has.
 *
 * @param layouts The layouts of the provider of the player.
 * @param layout The layout of the player.
 */
export const getAddablePositions = function (
  layouts: MultiChannelLayouts,
  layout: ChannelLayout,
): SpeakerPosition[] {
  const channels = layouts[layout];
  if (!channels) return [];
  return ADD_ORDER.filter((position) => {
    const added = POSITION_CHANNELS[position];
    return (
      !added.some((channel) => channels.includes(channel)) &&
      !!findLayout(layouts, [...channels, ...added])
    );
  });
};

/**
 * The channels a multi-channel player can let go, each group with every speaker on it: one
 * speaker, or two that can only go together. The speakers that stay are a set of their own,
 * in one of the layouts of the provider.
 *
 * @param layouts The layouts of the provider of the player.
 * @param entries Every entry of the config of the player.
 */
export const getRemovableChannels = function (
  layouts: MultiChannelLayouts,
  entries: ConfigEntryUI[],
): SpeakerChannel[][] {
  const speakers = getSpeakers(entries);
  const canGo = (...leaving: MultiChannelSpeaker[]) => {
    const rest = speakers
      .filter((speaker) => !leaving.includes(speaker))
      .map(getSpeakerChannels);
    const layout = findLayout(layouts, rest.flat());
    return (
      rest.length >= MIN_SET_SPEAKERS &&
      !!layout &&
      rest.every((channels) => canHoldChannels(layout, channels))
    );
  };
  const single = speakers.filter((speaker) => canGo(speaker));
  const bound = speakers.filter((speaker) => !single.includes(speaker));
  const pairs = bound.flatMap((first, index) =>
    bound
      .slice(index + 1)
      .filter((second) => canGo(first, second))
      .map((second) => [first, second]),
  );
  return [...single.map((speaker) => [speaker]), ...pairs]
    .map((leaving) => sortChannels(leaving.flatMap(getSpeakerChannels)))
    .sort((a, b) => channelOrder(a[0]) - channelOrder(b[0]));
};

/**
 * The speakers of a multi-channel player that play these channels and no other ones. Empty
 * when no speakers do.
 *
 * @param entries Every entry of the config of the player.
 * @param channels The channels.
 */
export const getSpeakersOnChannels = function (
  entries: ConfigEntryUI[],
  channels: readonly SpeakerChannel[],
): MultiChannelSpeaker[] {
  const speakers = getSpeakers(entries).filter((speaker) =>
    getSpeakerChannels(speaker).every((channel) => channels.includes(channel)),
  );
  const played = speakers.flatMap(getSpeakerChannels);
  return channels.every((channel) => played.includes(channel)) ? speakers : [];
};

/** The position these channels are, undefined when they are no single position. */
export const getPosition = function (
  channels: readonly SpeakerChannel[],
): SpeakerPosition | undefined {
  return ADD_ORDER.find((position) =>
    isSameChannels(POSITION_CHANNELS[position], channels),
  );
};

/** The channels in the value of a channel choice, in the order a speaker plays them. */
export const getChoiceChannels = function (
  value: ConfigValueType | undefined,
): SpeakerChannel[] {
  return String(value ?? "")
    .split(CHANNEL_SEPARATOR)
    .filter(Boolean) as SpeakerChannel[];
};

/** The channels a speaker of a multi-channel player plays, in the order it plays them. */
export const getSpeakerChannels = function (
  speaker: Pick<MultiChannelSpeaker, "channel">,
): SpeakerChannel[] {
  return getChoiceChannels(speaker.channel?.value);
};

/**
 * What a speaker of a multi-channel player plays as one text, such as "Center + subwoofer":
 * the title the server gives its channel choice, else the names of the channels.
 */
export const getSpeakerChannelsLabel = function (
  speaker: Pick<MultiChannelSpeaker, "channel">,
): string {
  const channel = speaker.channel;
  const option = channel?.options.find(({ value }) => value === channel.value);
  return option?.title ?? getChannelsLabel(getSpeakerChannels(speaker));
};

/**
 * The speakers of a multi-channel player in the entries of its protocol, each with the
 * entries to show for it, in the order of their channels. A speaker is one the server
 * sends a state and a channel for; the other entries belong to no speaker.
 *
 * @param entries Every entry of the protocol, the hidden ones too.
 * @param visible The entries of the protocol that show.
 */
export const groupSpeakerEntries = function (
  entries: ConfigEntryUI[],
  visible: ConfigEntryUI[],
): SpeakerEntries {
  const valueOf = (number: number, field: string) =>
    entries.find((entry) => entry.key === `speaker_${number}_${field}`);
  const speakers = new Map<number, MultiChannelSpeaker>();
  for (const number of getSpeakerNumbers(entries)) {
    const stateEntry = valueOf(number, SPEAKER_STATE);
    const state = stateEntry?.value ?? stateEntry?.default_value;
    speakers.set(number, {
      number,
      name: String(valueOf(number, SPEAKER_NAME)?.value ?? ""),
      online: state === SPEAKER_ONLINE,
      unsupported: state === SPEAKER_UNSUPPORTED,
      entries: [],
    });
  }
  const others: ConfigEntryUI[] = [];
  for (const entry of visible) {
    const match = SPEAKER_KEY.exec(entry.key);
    const speaker = match ? speakers.get(Number(match[1])) : undefined;
    if (!match || !speaker) {
      others.push(entry);
      continue;
    }
    const field = match[2];
    if (field === SPEAKER_CHANNEL) speaker.channel = entry;
    // the row names the speaker, and says it is online, which is all its state says then
    if (field === SPEAKER_NAME || (field === SPEAKER_STATE && speaker.online)) {
      continue;
    }
    speaker.entries.push(entry);
  }
  return {
    speakers: [...speakers.values()].sort(
      (a, b) =>
        channelOrder(getSpeakerChannels(a)[0]) -
          channelOrder(getSpeakerChannels(b)[0]) || a.number - b.number,
    ),
    others,
  };
};

/**
 * The change that keeps every speaker on a channel of its own when one moves to a channel:
 * the speaker on that channel takes the one the other leaves. Undefined when the entry is
 * no channel of a speaker, or no other speaker is on that channel.
 *
 * @param speakers The speakers of the multi-channel player.
 * @param entry The channel entry of the speaker that moves, still holding its old value.
 * @param value The channel it moves to.
 */
export const getChannelSwap = function (
  speakers: MultiChannelSpeaker[],
  entry: ConfigEntryUI,
  value: ConfigValueType,
): ChannelChange | undefined {
  if (!speakers.some((speaker) => speaker.channel === entry)) return undefined;
  const other = speakers.find(
    (speaker) => speaker.channel !== entry && speaker.channel?.value === value,
  )?.channel;
  return other ? { entry: other, value: entry.value ?? null } : undefined;
};

/** The layout with these channels, in any order. */
function findLayout(
  layouts: MultiChannelLayouts,
  channels: readonly SpeakerChannel[],
): ChannelLayout | undefined {
  return (Object.keys(layouts) as ChannelLayout[]).find((layout) =>
    isSameChannels(layouts[layout] ?? [], channels),
  );
}

/** Whether two lists hold the same channels, in any order. */
function isSameChannels(
  left: readonly SpeakerChannel[],
  right: readonly SpeakerChannel[],
): boolean {
  return (
    left.length === right.length &&
    left.every((channel) => right.includes(channel))
  );
}

/** Every speaker in the config of a multi-channel player, in the order of their channels. */
function getSpeakers(entries: ConfigEntryUI[]): MultiChannelSpeaker[] {
  return groupSpeakerEntries(entries, entries).speakers.filter(
    (speaker) => getSpeakerChannels(speaker).length > 0,
  );
}

/** The numbers of the speakers in entries of one protocol: each with a state and a channel. */
function getSpeakerNumbers(entries: Pick<ConfigEntryUI, "key">[]): Set<number> {
  const fieldsByNumber = new Map<number, Set<string>>();
  for (const entry of entries) {
    const match = SPEAKER_KEY.exec(entry.key);
    if (!match) continue;
    const number = Number(match[1]);
    const fields = fieldsByNumber.get(number) ?? new Set<string>();
    fields.add(match[2]);
    fieldsByNumber.set(number, fields);
  }
  return new Set(
    [...fieldsByNumber]
      .filter(
        ([, fields]) =>
          fields.has(SPEAKER_STATE) && fields.has(SPEAKER_CHANNEL),
      )
      .map(([number]) => number),
  );
}

/** These channels in the order they show. */
function sortChannels(channels: SpeakerChannel[]): SpeakerChannel[] {
  return [...channels].sort((a, b) => channelOrder(a) - channelOrder(b));
}

/** The place of a channel in the order they show, unknown ones last. */
function channelOrder(channel: SpeakerChannel | undefined): number {
  const index = CHANNEL_ORDER.indexOf(channel ?? "");
  return index === -1 ? CHANNEL_ORDER.length : index;
}
