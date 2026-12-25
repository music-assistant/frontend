import {
  canCombineSpeakers,
  isWideLayout,
  type MultiChannelLayouts,
} from "@/helpers/multi_channel";
import { api } from "@/plugins/api";
import type { Player, SpeakerChannel } from "@/plugins/api/interfaces";
import { computed, ref, watch, type ComputedRef } from "vue";

/**
 * The channels of a multi-channel player made of speakers in a layout wider than 2.1, as its
 * provider lists them. Undefined for any other player, and while the list loads.
 *
 * @param player Returns the player.
 */
export function useWideLayoutChannels(
  player: () => Player | undefined,
): ComputedRef<readonly SpeakerChannel[] | undefined> {
  const layouts = ref<MultiChannelLayouts>({});
  let requestId = 0;

  const layout = computed(() => {
    const value = player()?.channel_layout;
    return value && isWideLayout(value) ? value : undefined;
  });

  // only the provider that combined the speakers knows the layout; a device that is a set of
  // its own has none
  const provider = computed(() => {
    const instanceId = player()?.provider;
    return layout.value && instanceId && canCombineSpeakers(instanceId)
      ? instanceId
      : undefined;
  });

  watch(
    provider,
    async (instanceId) => {
      const request = ++requestId;
      layouts.value = {};
      if (!instanceId) return;
      // a failed command is already reported by the api layer
      const result = await api
        .getMultiChannelLayouts(instanceId)
        .catch(() => ({}));
      if (request === requestId) layouts.value = result;
    },
    { immediate: true },
  );

  return computed(() =>
    layout.value ? layouts.value[layout.value] : undefined,
  );
}
