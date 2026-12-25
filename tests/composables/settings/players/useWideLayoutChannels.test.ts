import { useWideLayoutChannels } from "@/composables/settings/players/useWideLayoutChannels";
import type { MultiChannelLayouts } from "@/helpers/multi_channel";
import {
  ChannelLayout,
  type Player,
  ProviderFeature,
} from "@/plugins/api/interfaces";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref } from "vue";
import { WIDE_LAYOUTS } from "../../../fixtures/multiChannelLayouts";
import { player as makePlayer } from "../../../fixtures/player";

const { apiMock } = vi.hoisted(() => ({
  apiMock: { getMultiChannelLayouts: vi.fn(), getProvider: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
}));

describe("useWideLayoutChannels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.getProvider.mockReturnValue({
      supported_features: [ProviderFeature.CREATE_MULTI_CHANNEL_PLAYER],
    });
    apiMock.getMultiChannelLayouts.mockResolvedValue(WIDE_LAYOUTS);
  });

  it("follows the layout of the player and asks its provider once", async () => {
    const player = ref(set(ChannelLayout.STEREO));
    const channels = use(() => player.value);
    await flushPromises();
    expect(channels.value).toBeUndefined();
    expect(apiMock.getMultiChannelLayouts).not.toHaveBeenCalled();

    player.value = set(ChannelLayout.LAYOUT_5_1);
    await flushPromises();
    expect(channels.value).toEqual(WIDE_LAYOUTS[ChannelLayout.LAYOUT_5_1]);

    player.value = set(ChannelLayout.LAYOUT_7_1);
    await flushPromises();
    expect(channels.value).toEqual(WIDE_LAYOUTS[ChannelLayout.LAYOUT_7_1]);
    expect(apiMock.getMultiChannelLayouts).toHaveBeenCalledExactlyOnceWith(
      "sendspin",
    );
  });

  it("keeps the channels of the latest provider when an earlier one answers late", async () => {
    const answers: Record<string, (layouts: MultiChannelLayouts) => void> = {};
    apiMock.getMultiChannelLayouts.mockImplementation(
      (provider: string) =>
        new Promise((resolve) => (answers[provider] = resolve)),
    );
    const player = ref(set(ChannelLayout.LAYOUT_3_0, "first"));
    const channels = use(() => player.value);
    player.value = set(ChannelLayout.LAYOUT_3_0, "second");
    await flushPromises();

    const latest = WIDE_LAYOUTS[ChannelLayout.LAYOUT_3_0]!;
    answers.second({ [ChannelLayout.LAYOUT_3_0]: latest });
    await flushPromises();
    answers.first({ [ChannelLayout.LAYOUT_3_0]: latest.toReversed() });
    await flushPromises();

    expect(channels.value).toEqual(latest);
  });

  it("knows no channels when the provider does not answer", async () => {
    apiMock.getMultiChannelLayouts.mockRejectedValueOnce(new Error("Refused"));
    const channels = use(() => set(ChannelLayout.LAYOUT_5_1));
    await flushPromises();

    expect(channels.value).toBeUndefined();
  });

  function use(player: () => Player | undefined) {
    return effectScope().run(() => useWideLayoutChannels(player))!;
  }
});

function set(layout: ChannelLayout, provider = "sendspin"): Player {
  return makePlayer({ provider, channel_layout: layout });
}
