import {
  assignChannelSpeaker,
  canHoldChannels,
  changeChannelLayout,
  type ChannelSpeakers,
  getChannelsOf,
  isWideLayout,
  type MultiChannelLayouts,
  POSITION_CHANNELS,
  type SpeakerChannelCounts,
} from "@/helpers/multi_channel";
import type { ChannelLayout, SpeakerChannel } from "@/plugins/api/interfaces";
import { computed, ref, type Ref } from "vue";

export interface ChannelCountMisfit {
  player_id: string;
  // how many channels the speaker is on, which it can not play together
  picked: number;
  // how many it can play together in this layout
  playable: number[];
}

/**
 * The speaker picked for each channel of a multi-channel player to be. A speaker can be on as
 * many channels as it plays together, but never on all of them: a set has two speakers or
 * more. On the way to six channels it can be on three, which is a misfit until the count is
 * one it can play.
 *
 * @param playerId The player id of the speaker that always has a channel.
 * @param channelCounts How many channels each speaker can play together; one channel for a
 *   speaker it does not hold.
 */
export function useChannelSpeakers(
  playerId: Ref<string>,
  channelCounts: Ref<SpeakerChannelCounts>,
) {
  // the layouts to pick from, in the order they show, and the one picked
  const layouts = ref<MultiChannelLayouts>({});
  const layout = ref<ChannelLayout>();
  const speakers = ref<ChannelSpeakers>({});

  const channels = computed(() =>
    layout.value ? (layouts.value[layout.value] ?? []) : [],
  );

  // whether the layout has room for a speaker on two channels
  const canShareChannels = computed(
    () =>
      !!layout.value && canHoldChannels(layout.value, POSITION_CHANNELS.front),
  );

  // whether a speaker can be on more than two channels of the layout
  const canShareMoreThanTwo = computed(
    () =>
      isWide() &&
      Object.keys(channelCounts.value).some(
        (speaker) => getMaxChannels(speaker) > 2,
      ),
  );

  const misfits = computed<ChannelCountMisfit[]>(() =>
    [...new Set(Object.values(speakers.value))].flatMap((speaker) => {
      // a swapped row can be empty
      if (speaker === undefined) return [];
      const picked = getChannelsOf(speakers.value, speaker).length;
      const playable = getPlayableCounts(speaker);
      return playable.includes(picked)
        ? []
        : [{ player_id: speaker, picked, playable }];
    }),
  );

  /** Start over on the first of these layouts, with the speaker that stays on its first channel. */
  function reset(newLayouts: MultiChannelLayouts) {
    layouts.value = newLayouts;
    layout.value = Object.keys(newLayouts)[0] as ChannelLayout | undefined;
    speakers.value = changeChannelLayout({}, channels.value, playerId.value);
  }

  /** Change the layout; each speaker keeps the channels it can play there. */
  function setLayout(value: ChannelLayout | undefined) {
    layout.value = value;
    speakers.value = changeChannelLayout(
      speakers.value,
      channels.value,
      playerId.value,
      canPlayTogether,
    );
  }

  /** Put a speaker on a channel, next to the ones it has when it can play them together. */
  function pickSpeaker(channel: SpeakerChannel, speaker: string) {
    speakers.value = assignChannelSpeaker(
      speakers.value,
      channel,
      speaker,
      canPlayTogether,
    );
  }

  function clearChannel(channel: SpeakerChannel) {
    const rest = { ...speakers.value };
    delete rest[channel];
    speakers.value = rest;
  }

  /** Swap the speakers of the first two channels. */
  function swapChannels() {
    const [first, second] = channels.value;
    speakers.value = {
      ...speakers.value,
      [first]: speakers.value[second],
      [second]: speakers.value[first],
    };
  }

  /** Whether a channel is the only one of the speaker that always has one. */
  function isOnlyChannelOfPlayer(channel: SpeakerChannel): boolean {
    return (
      speakers.value[channel] === playerId.value &&
      getChannelsOf(speakers.value, playerId.value).length === 1
    );
  }

  /**
   * Whether a speaker has no room for this channel next to its other ones. A speaker that can
   * share none is free: picking it moves it.
   */
  function isTaken(speaker: string, channel: SpeakerChannel): boolean {
    if (!isWide()) return false;
    const others = getChannelsOf(speakers.value, speaker).filter(
      (other) => other !== channel,
    );
    const max = getMaxChannels(speaker);
    return max > 1 && others.length >= max;
  }

  function canPlayTogether(
    speaker: string,
    shared: readonly SpeakerChannel[],
  ): boolean {
    return (
      !!layout.value &&
      shared.length <= getMaxChannels(speaker) &&
      canHoldChannels(layout.value, shared)
    );
  }

  function getMaxChannels(speaker: string): number {
    return Math.max(...getPlayableCounts(speaker));
  }

  function getPlayableCounts(speaker: string): number[] {
    const counts = channelCounts.value[speaker] ?? [];
    return [
      1,
      ...counts.filter((count) => count > 1 && count < channels.value.length),
    ];
  }

  function isWide(): boolean {
    return !!layout.value && isWideLayout(layout.value);
  }

  return {
    layouts,
    layout,
    channels,
    speakers,
    canShareChannels,
    canShareMoreThanTwo,
    misfits,
    reset,
    setLayout,
    pickSpeaker,
    clearChannel,
    swapChannels,
    isOnlyChannelOfPlayer,
    isTaken,
  };
}
