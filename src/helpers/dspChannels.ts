import { AudioChannel, SpeakerChannel } from "@/plugins/api/interfaces";

/** The speakers a player's stream carries, after its "Output channel mode". */
export type OutputChannelLayout = "stereo" | "5.1" | "7.1";

// SL/SR is the surround pair of 5.1 and 7.1, BL/BR the rear pair of 7.1 only
const LAYOUT_SPEAKERS: Record<OutputChannelLayout, AudioChannel[]> = {
  stereo: [AudioChannel.FL, AudioChannel.FR],
  "5.1": [
    AudioChannel.FL,
    AudioChannel.FR,
    AudioChannel.FC,
    AudioChannel.LFE,
    AudioChannel.SL,
    AudioChannel.SR,
  ],
  "7.1": [
    AudioChannel.FL,
    AudioChannel.FR,
    AudioChannel.FC,
    AudioChannel.LFE,
    AudioChannel.SL,
    AudioChannel.SR,
    AudioChannel.BL,
    AudioChannel.BR,
  ],
};

// the speaker positions of a multi-channel player as the channels of its stream
const SPEAKER_CHANNELS: Partial<Record<SpeakerChannel, AudioChannel>> = {
  [SpeakerChannel.FRONT_LEFT]: AudioChannel.FL,
  [SpeakerChannel.FRONT_RIGHT]: AudioChannel.FR,
  [SpeakerChannel.FRONT_CENTER]: AudioChannel.FC,
  [SpeakerChannel.LFE]: AudioChannel.LFE,
  [SpeakerChannel.SIDE_LEFT]: AudioChannel.SL,
  [SpeakerChannel.SIDE_RIGHT]: AudioChannel.SR,
  [SpeakerChannel.BACK_LEFT]: AudioChannel.BL,
  [SpeakerChannel.BACK_RIGHT]: AudioChannel.BR,
};

// a speaker is named by the speaker position of a multi-channel player
const SPEAKER_LABEL_KEYS: Partial<Record<AudioChannel, string>> = {
  [AudioChannel.ALL]: "settings.dsp.channels.ALL",
  [AudioChannel.FL]: "settings.multi_channel.channels.front_left",
  [AudioChannel.FR]: "settings.multi_channel.channels.front_right",
  [AudioChannel.FC]: "settings.multi_channel.channels.front_center",
  [AudioChannel.LFE]: "settings.multi_channel.channels.lfe",
  [AudioChannel.SL]: "settings.multi_channel.channels.side_left",
  [AudioChannel.SR]: "settings.multi_channel.channels.side_right",
  [AudioChannel.BL]: "settings.multi_channel.channels.back_left",
  [AudioChannel.BR]: "settings.multi_channel.channels.back_right",
};

// Equalizer APO names the channels of a Windows speaker layout
const APO_NAMES: Partial<Record<AudioChannel, string>> = {
  [AudioChannel.FL]: "L",
  [AudioChannel.FR]: "R",
  [AudioChannel.FC]: "C",
  [AudioChannel.LFE]: "SUB",
  [AudioChannel.BL]: "RL",
  [AudioChannel.BR]: "RR",
  [AudioChannel.SL]: "SL",
  [AudioChannel.SR]: "SR",
};

const APO_IMPORT_NAMES: Record<string, AudioChannel> = {
  ...Object.fromEntries(
    Object.entries(APO_NAMES).map(([channel, name]) => [
      name,
      channel as AudioChannel,
    ]),
  ),
  FL: AudioChannel.FL,
  FR: AudioChannel.FR,
  LFE: AudioChannel.LFE,
};

// Windows orders a 7.1 layout with its rear pair ahead of its surround pair
const APO_CHANNEL_ORDER = [
  AudioChannel.FL,
  AudioChannel.FR,
  AudioChannel.FC,
  AudioChannel.LFE,
  AudioChannel.BL,
  AudioChannel.BR,
  AudioChannel.SL,
  AudioChannel.SR,
];

const APO_SURROUND_PAIR: Partial<Record<AudioChannel, AudioChannel>> = {
  [AudioChannel.BL]: AudioChannel.SL,
  [AudioChannel.BR]: AudioChannel.SR,
};

/**
 * The layout a player's stream takes from the "Output channel mode" of its outputs: 7.1 when
 * any output plays 7.1, else 5.1 when any plays 5.1, else stereo.
 *
 * @param modes The "Output channel mode" value of each output of the player.
 */
export function outputChannelLayout(modes: unknown[]): OutputChannelLayout {
  if (modes.includes("7.1")) return "7.1";
  if (modes.includes("5.1")) return "5.1";
  return "stereo";
}

/** The speakers of a stream in this layout. */
export function layoutSpeakers(layout: OutputChannelLayout): AudioChannel[] {
  return LAYOUT_SPEAKERS[layout];
}

/**
 * The speakers of a multi-channel player on these channels, in the same order.
 *
 * @param channels The channels of the layout of the player.
 */
export function multiChannelSpeakers(
  channels: readonly SpeakerChannel[],
): AudioChannel[] {
  return channels.flatMap((channel) => SPEAKER_CHANNELS[channel] ?? []);
}

/**
 * These channels, plus each stored channel they do not hold, so a stored setting stays visible
 * after the player's layout shrinks.
 *
 * @param channels The channels the player offers.
 * @param stored The channels the settings hold.
 */
export function channelsIncludingStored(
  channels: AudioChannel[],
  stored: Iterable<AudioChannel>,
): AudioChannel[] {
  const result = [...channels];
  for (const channel of stored) {
    if (!result.includes(channel)) result.push(channel);
  }
  return result;
}

/** The translation key of a speaker's name, or of all speakers for ALL. */
export function channelLabelKey(channel: AudioChannel): string {
  return SPEAKER_LABEL_KEYS[channel] ?? "settings.dsp.channels.unknown";
}

/** The translation key of a speaker's short name, as on an equalizer band. */
export function channelCompactLabelKey(channel: AudioChannel): string {
  return channel in APO_NAMES
    ? `settings.dsp.channels_compact.${channel}`
    : channelLabelKey(channel);
}

/** The Equalizer APO name of a speaker. */
export function apoChannelName(channel: AudioChannel): string {
  return APO_NAMES[channel] ?? channel;
}

/**
 * The channels an Equalizer APO `Channel:` line selects on a player with these speakers. A
 * line selects ALL when it says `all` or names every speaker of the player, else the speakers
 * it names: by name, or by number from 1 in the order of the player's own layout (5 and 6
 * are the surround pair of 5.1 and the rear pair of 7.1). A name or number it does not know is
 * skipped, so a line of only those selects none.
 *
 * @param line The channels of the line, after `Channel:`.
 * @param speakers The speakers of the player.
 * @param rearPairIsSurround Read the rear pair of the file as the surround pair of a 5.1
 *   player, for a file without a surround pair of its own (see `apoNamesSurroundPair`).
 */
export function apoLineChannels(
  line: string,
  speakers: AudioChannel[],
  rearPairIsSurround: boolean,
): AudioChannel[] {
  if (apoLineSaysAll(line)) return [AudioChannel.ALL];
  const tokens = apoLineTokens(line);
  const numbered = APO_CHANNEL_ORDER.filter((channel) =>
    speakers.includes(channel),
  );
  const named = new Set<AudioChannel>();
  for (const token of tokens) {
    let channel = APO_IMPORT_NAMES[token] ?? numbered[Number(token) - 1];
    if (!channel) continue;
    const surround = APO_SURROUND_PAIR[channel];
    if (
      rearPairIsSurround &&
      surround &&
      !speakers.includes(channel) &&
      speakers.includes(surround)
    )
      channel = surround;
    named.add(channel);
  }
  if (speakers.every((speaker) => named.has(speaker))) {
    return [AudioChannel.ALL];
  }
  return [...named];
}

/**
 * Whether an Equalizer APO `Channel:` line says `all`, as opposed to naming the speakers.
 *
 * @param line The channels of the line, after `Channel:`.
 */
export function apoLineSaysAll(line: string): boolean {
  return apoLineTokens(line).includes("ALL");
}

/**
 * Whether a `Channel:` line of an Equalizer APO file names the surround pair (`SL` or `SR`).
 *
 * @param lines The lines of the file.
 */
export function apoNamesSurroundPair(lines: string[]): boolean {
  return lines.some(
    (line) =>
      line.startsWith("Channel:") &&
      apoLineTokens(line.slice("Channel:".length)).some(
        (token) => token === "SL" || token === "SR",
      ),
  );
}

function apoLineTokens(line: string): string[] {
  return line.trim().toUpperCase().split(/\s+/);
}
