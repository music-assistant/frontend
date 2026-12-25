import { api } from "@/plugins/api";
import { SpeakerChannel } from "@/plugins/api/interfaces";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { BACK_LEFT, BACK_RIGHT, FRONT_CENTER, LFE, SIDE_LEFT, SIDE_RIGHT } =
  SpeakerChannel;

describe("multi-channel player commands", () => {
  beforeEach(() => {
    vi.spyOn(api, "sendCommand").mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a player with a channel or a list of them for each speaker", () => {
    void api.createMultiChannelPlayer("sendspin", "Studio", {
      left: SIDE_LEFT,
      center: [FRONT_CENTER, LFE],
    });

    expect(sent()).toEqual([
      "players/create_multi_channel_player",
      {
        provider: "sendspin",
        name: "Studio",
        members: { left: "side_left", center: ["front_center", "lfe"] },
      },
    ]);
  });

  it("adds one speaker without the fields of a second one", () => {
    void api.addMultiChannelSpeaker("studio", "amp", [BACK_LEFT, BACK_RIGHT]);

    expect(sent()).toEqual([
      "players/add_multi_channel_speaker",
      {
        player_id: "studio",
        speaker: "amp",
        channel: ["back_left", "back_right"],
      },
    ]);
  });

  it("adds two speakers in one command", () => {
    void api.addMultiChannelSpeaker(
      "studio",
      "left",
      SIDE_LEFT,
      "right",
      SIDE_RIGHT,
    );

    expect(sent()).toEqual([
      "players/add_multi_channel_speaker",
      {
        player_id: "studio",
        speaker: "left",
        channel: "side_left",
        second_speaker: "right",
        second_channel: "side_right",
      },
    ]);
  });

  it("removes one speaker without the number of a second one", () => {
    void api.removeMultiChannelSpeaker("studio", 2);

    expect(sent()).toEqual([
      "players/remove_multi_channel_speaker",
      { player_id: "studio", number: 2 },
    ]);
  });

  it("removes two speakers in one command", () => {
    void api.removeMultiChannelSpeaker("studio", 4, 2);

    expect(sent()).toEqual([
      "players/remove_multi_channel_speaker",
      { player_id: "studio", number: 4, second_number: 2 },
    ]);
  });
});

/** The only command sent, with its arguments as they go over the wire. */
function sent(): unknown[] {
  expect(api.sendCommand).toHaveBeenCalledOnce();
  const [command, args] = vi.mocked(api.sendCommand).mock.calls[0];
  return [command, JSON.parse(JSON.stringify(args))];
}
