import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DSPLoudness from "@/components/dsp/DSPLoudness.vue";
import {
  type AudioOutputDetails,
  DSPFilterType,
  type LoudnessFilter,
} from "@/plugins/api/interfaces";
import {
  audioDSPDetails,
  audioOutputDetails,
} from "../../fixtures/audioProcessing";

const apiMock = vi.hoisted(() => ({
  players: {} as Record<
    string,
    {
      volume_level: number | null;
      active_source_audio?: { outputs: AudioOutputDetails[] };
    }
  >,
  queues: {},
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));

const loudness: LoudnessFilter = {
  type: DSPFilterType.LOUDNESS,
  enabled: true,
  reference_volume: 40,
};

function mountLoudness() {
  return mount(DSPLoudness, {
    props: { playerId: "player-1", modelValue: structuredClone(loudness) },
  });
}

beforeEach(() => {
  apiMock.players = {};
});

describe("DSPLoudness", () => {
  it("offers no current volume at volume 0, which the server rejects", () => {
    apiMock.players = { "player-1": { volume_level: 0 } };

    const button = mountLoudness()
      .findAll("button")
      .find((item) => item.text() === "Use current volume");
    expect(button?.attributes("disabled")).toBeDefined();
  });

  it.each([
    [4.5, "Loudness adds 4.5 dB of bass now."],
    [0, "Loudness adds no bass now."],
  ])("shows the boost of %d dB the speaker plays", (bass, text) => {
    apiMock.players = {
      "player-1": {
        volume_level: 25,
        active_source_audio: {
          outputs: [
            audioOutputDetails({
              player_ids: ["player-1"],
              dsp: audioDSPDetails({ loudness_bass_db: bass }),
            }),
          ],
        },
      },
    };

    expect(mountLoudness().get("[data-testid='loudness-now']").text()).toBe(
      text,
    );
  });

  it("says that a player without a known volume gets no bass", () => {
    apiMock.players = { "player-1": { volume_level: null } };

    expect(
      mountLoudness().find("[data-testid='loudness-no-volume']").exists(),
    ).toBe(true);
  });
});
