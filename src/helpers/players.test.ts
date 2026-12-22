import { ChannelLayout, Player, PlayerType } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import {
  canPlayAudio,
  getChannelLayoutLabel,
  getPlayerTypeLabel,
  isSpeakerPlayer,
} from "./players";

const player = (type: PlayerType, channel_layout?: ChannelLayout | null) =>
  ({ type, channel_layout }) as Player;

describe("isSpeakerPlayer", () => {
  it("holds for a speaker and for a set of speakers", () => {
    expect(isSpeakerPlayer(player(PlayerType.PLAYER))).toBe(true);
    expect(isSpeakerPlayer(player(PlayerType.MULTI_CHANNEL))).toBe(true);
  });

  it("does not hold for a group player, a screen or no player", () => {
    expect(isSpeakerPlayer(player(PlayerType.GROUP))).toBe(false);
    expect(isSpeakerPlayer(player(PlayerType.DISPLAY))).toBe(false);
    expect(isSpeakerPlayer(undefined)).toBe(false);
  });
});

describe("canPlayAudio", () => {
  it("holds for a speaker, a set of speakers and a group player", () => {
    expect(canPlayAudio(player(PlayerType.PLAYER))).toBe(true);
    expect(canPlayAudio(player(PlayerType.MULTI_CHANNEL))).toBe(true);
    expect(canPlayAudio(player(PlayerType.GROUP))).toBe(true);
  });

  it.each([
    PlayerType.VISUALIZER,
    PlayerType.DISPLAY,
    PlayerType.LIGHT,
    PlayerType.SOURCE,
    PlayerType.CONTROLLER,
  ])("does not hold for a %s player", (type) => {
    expect(canPlayAudio(player(type))).toBe(false);
  });

  it("does not hold for no player", () => {
    expect(canPlayAudio(undefined)).toBe(false);
  });
});

describe("getPlayerTypeLabel", () => {
  it("names the type alone for a player without a layout to show", () => {
    expect(getPlayerTypeLabel(player(PlayerType.PLAYER))).toBe("Player");
    expect(getPlayerTypeLabel(player(PlayerType.PLAYER, null))).toBe("Player");
    expect(
      getPlayerTypeLabel(
        player(PlayerType.MULTI_CHANNEL, ChannelLayout.UNKNOWN),
      ),
    ).toBe("Multi-channel");
  });

  it("adds the layout of a set of speakers", () => {
    expect(
      getPlayerTypeLabel(
        player(PlayerType.MULTI_CHANNEL, ChannelLayout.STEREO),
      ),
    ).toBe("Multi-channel ·\u00a0Stereo pair");
    expect(
      getPlayerTypeLabel(
        player(PlayerType.MULTI_CHANNEL, ChannelLayout.LAYOUT_2_1),
      ),
    ).toBe("Multi-channel ·\u00a0Stereo with subwoofer");
    expect(
      getPlayerTypeLabel(
        player(PlayerType.MULTI_CHANNEL, ChannelLayout.LAYOUT_1_1),
      ),
    ).toBe("Multi-channel ·\u00a0Speaker with subwoofer");
    expect(
      getPlayerTypeLabel(
        player(PlayerType.MULTI_CHANNEL, ChannelLayout.LAYOUT_5_1),
      ),
    ).toBe("Multi-channel ·\u00a05.1");
  });
});

describe("getChannelLayoutLabel", () => {
  it("names a layout to pick by the speakers it takes", () => {
    expect(getChannelLayoutLabel(ChannelLayout.LAYOUT_2_1)).toBe(
      "Stereo pair with subwoofer",
    );
    expect(getChannelLayoutLabel(ChannelLayout.LAYOUT_1_1)).toBe(
      "Speaker with subwoofer",
    );
    expect(getChannelLayoutLabel(ChannelLayout.LAYOUT_5_1)).toBe("5.1");
  });
});
