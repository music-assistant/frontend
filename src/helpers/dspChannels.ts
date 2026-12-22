import { AudioChannel } from "@/plugins/api/interfaces";

const STEREO_CHANNELS: AudioChannel[] = [
  AudioChannel.ALL,
  AudioChannel.FL,
  AudioChannel.FR,
];

const LAYOUT_CHANNELS: Record<string, AudioChannel[]> = {
  off: STEREO_CHANNELS,
  stereo: STEREO_CHANNELS,
  "1.1": [AudioChannel.ALL, AudioChannel.FC, AudioChannel.LFE],
  "2.1": [...STEREO_CHANNELS, AudioChannel.LFE],
  "3.0": [...STEREO_CHANNELS, AudioChannel.FC],
  "3.1": [...STEREO_CHANNELS, AudioChannel.FC, AudioChannel.LFE],
  "4.0": [...STEREO_CHANNELS, AudioChannel.BL, AudioChannel.BR],
  "4.1": [
    ...STEREO_CHANNELS,
    AudioChannel.BL,
    AudioChannel.BR,
    AudioChannel.LFE,
  ],
  "5.0": [
    ...STEREO_CHANNELS,
    AudioChannel.FC,
    AudioChannel.BL,
    AudioChannel.BR,
  ],
  "5.1": [
    ...STEREO_CHANNELS,
    AudioChannel.FC,
    AudioChannel.LFE,
    AudioChannel.BL,
    AudioChannel.BR,
  ],
  "7.1": [
    ...STEREO_CHANNELS,
    AudioChannel.FC,
    AudioChannel.LFE,
    AudioChannel.BL,
    AudioChannel.BR,
    AudioChannel.SL,
    AudioChannel.SR,
  ],
};

const APO_EXPORT_NAMES: Partial<Record<AudioChannel, string>> = {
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
  ALL: AudioChannel.ALL,
  "1 2": AudioChannel.ALL,
  "L R": AudioChannel.ALL,
  L: AudioChannel.FL,
  "1": AudioChannel.FL,
  FL: AudioChannel.FL,
  R: AudioChannel.FR,
  "2": AudioChannel.FR,
  FR: AudioChannel.FR,
  C: AudioChannel.FC,
  "3": AudioChannel.FC,
  FC: AudioChannel.FC,
  SUB: AudioChannel.LFE,
  LFE: AudioChannel.LFE,
  "4": AudioChannel.LFE,
  RL: AudioChannel.BL,
  BL: AudioChannel.BL,
  "5": AudioChannel.BL,
  RR: AudioChannel.BR,
  BR: AudioChannel.BR,
  "6": AudioChannel.BR,
  SL: AudioChannel.SL,
  "7": AudioChannel.SL,
  SR: AudioChannel.SR,
  "8": AudioChannel.SR,
};

/** Channel targets for the layout a player is set to play. */
export function channelsForLayout(
  layout: string | null | undefined,
): AudioChannel[] {
  if (!layout) return STEREO_CHANNELS;
  return LAYOUT_CHANNELS[layout] ?? STEREO_CHANNELS;
}

/** Speakers of a layout, without the All target. */
export function speakersForLayout(
  layout: string | null | undefined,
): AudioChannel[] {
  return channelsForLayout(layout).filter(
    (channel) => channel !== AudioChannel.ALL,
  );
}

/** Whether the layout has an LFE speaker for bass management. */
export function layoutHasLfe(layout: string | null | undefined): boolean {
  return channelsForLayout(layout).includes(AudioChannel.LFE);
}

/**
 * Layout channels, plus any stored speaker the current layout no longer lists.
 * The stored value stays selectable so the editor can show what is saved.
 */
export function channelsIncludingStored(
  layoutChannels: AudioChannel[],
  stored: Iterable<AudioChannel | null | undefined>,
): AudioChannel[] {
  const channels = [...layoutChannels];
  for (const channel of stored) {
    if (
      !channel ||
      channel === AudioChannel.UNKNOWN ||
      channels.includes(channel)
    ) {
      continue;
    }
    channels.push(channel);
  }
  return channels;
}

/** Equalizer APO channel name for a stored FLAC speaker name. */
export function apoExportName(channel: AudioChannel): string {
  return APO_EXPORT_NAMES[channel] ?? channel;
}

/** Stored speaker name for an Equalizer APO Channel: line. */
export function apoImportChannel(name: string): AudioChannel | undefined {
  return APO_IMPORT_NAMES[name.trim().toUpperCase()];
}
