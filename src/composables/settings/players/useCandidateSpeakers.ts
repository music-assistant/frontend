import type { SpeakerChannelCounts } from "@/helpers/multi_channel";
import { getPlayerDisplayName } from "@/helpers/players";
import { api } from "@/plugins/api";
import { computed, ref, type Ref } from "vue";

export interface CandidateSpeaker {
  player_id: string;
  name: string;
}

/**
 * The speakers a dialog offers to add to a multi-channel player: those the server lists for
 * the provider, in the order of their names. With how many channels each speaker the server
 * lists can play together, the one the list leaves out too.
 *
 * @param exclude The player id of a speaker the list leaves out.
 */
export function useCandidateSpeakers(exclude: Ref<string | undefined>) {
  // undefined while the list loads
  const listed = ref<SpeakerChannelCounts>();
  let requestId = 0;

  const channelCounts = computed<SpeakerChannelCounts>(
    () => listed.value ?? {},
  );

  const candidates = computed<CandidateSpeaker[]>(() =>
    Object.keys(channelCounts.value)
      .filter((id) => id !== exclude.value)
      .flatMap((id) => {
        const player = api.players[id];
        return player
          ? [{ player_id: id, name: getPlayerDisplayName(player) }]
          : [];
      })
      .sort((left, right) =>
        left.name.localeCompare(right.name, undefined, { sensitivity: "base" }),
      ),
  );

  const noSpeakers = computed(
    () => listed.value !== undefined && candidates.value.length === 0,
  );

  /** Load the list of a provider (instance), replacing the one shown. */
  async function load(provider: string) {
    const request = ++requestId;
    listed.value = undefined;
    let counts: SpeakerChannelCounts;
    try {
      counts = await api.getMultiChannelCandidateChannelCounts(provider);
    } catch {
      // a failed command is already reported by the api layer
      counts = {};
    }
    // a dialog opened again meanwhile asked for the speakers of another player
    if (request === requestId) listed.value = counts;
  }

  return { candidates, channelCounts, noSpeakers, load };
}
