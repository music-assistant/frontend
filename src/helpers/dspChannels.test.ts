import { describe, expect, it } from "vitest";
import { AudioChannel, ChannelLayout } from "@/plugins/api/interfaces";
import {
  apoChannelName,
  apoLineChannels,
  apoLineSaysAll,
  apoNamesSurroundPair,
  channelCompactLabelKey,
  channelLabelKey,
  channelsIncludingStored,
  layoutSpeakers,
  multiChannelSpeakers,
  outputChannelLayout,
} from "@/helpers/dspChannels";
import { WIDE_LAYOUTS } from "../../tests/fixtures/multiChannelLayouts";

const { ALL, FL, FR, FC, LFE, SL, SR, BL, BR, UNKNOWN } = AudioChannel;

describe("outputChannelLayout", () => {
  it.each([
    [["stereo"], "stereo"],
    [["left", "mono"], "stereo"],
    [[], "stereo"],
    [["stereo", "5.1"], "5.1"],
    [["5.1", "7.1"], "7.1"],
  ])("takes %j as %s", (modes, layout) => {
    expect(outputChannelLayout(modes)).toBe(layout);
  });
});

describe("layoutSpeakers", () => {
  it("names the speakers of each layout, with the surround pair on SL and SR", () => {
    expect(layoutSpeakers("stereo")).toEqual([FL, FR]);
    expect(layoutSpeakers("5.1")).toEqual([FL, FR, FC, LFE, SL, SR]);
    expect(layoutSpeakers("7.1")).toEqual([FL, FR, FC, LFE, SL, SR, BL, BR]);
  });
});

describe("multiChannelSpeakers", () => {
  it.each([
    [ChannelLayout.LAYOUT_3_0, [FL, FR, FC]],
    [ChannelLayout.LAYOUT_4_1, [FL, FR, LFE, SL, SR]],
    [ChannelLayout.LAYOUT_5_1, layoutSpeakers("5.1")],
    [ChannelLayout.LAYOUT_7_1, layoutSpeakers("7.1")],
  ])("names the speakers of a %s player", (layout, speakers) => {
    expect(multiChannelSpeakers(WIDE_LAYOUTS[layout] ?? [])).toEqual(speakers);
  });
});

describe("channelsIncludingStored", () => {
  it("adds each stored channel the player lacks once", () => {
    expect(
      channelsIncludingStored([ALL, FL, FR], [FC, FL, FC, UNKNOWN]),
    ).toEqual([ALL, FL, FR, FC, UNKNOWN]);
  });
});

describe("channel labels", () => {
  it("names a speaker after its position and an unknown one readably", () => {
    expect(channelLabelKey(SL)).toBe(
      "settings.multi_channel.channels.side_left",
    );
    expect(channelLabelKey(BR)).toBe(
      "settings.multi_channel.channels.back_right",
    );
    expect(channelLabelKey(ALL)).toBe("settings.dsp.channels.ALL");
    expect(channelLabelKey(UNKNOWN)).toBe("settings.dsp.channels.unknown");
    expect(channelCompactLabelKey(UNKNOWN)).toBe(
      "settings.dsp.channels.unknown",
    );
    expect(channelCompactLabelKey(FC)).toBe("settings.dsp.channels_compact.FC");
  });
});

describe("apoLineChannels", () => {
  const stereo = layoutSpeakers("stereo");
  const surround = layoutSpeakers("5.1");
  const wide = layoutSpeakers("7.1");

  it.each([
    ["all", stereo, [ALL]],
    ["L R", stereo, [ALL]],
    ["1 2", stereo, [ALL]],
    ["L R", surround, [FL, FR]],
    ["1 2", surround, [FL, FR]],
    ["C SUB", surround, [FC, LFE]],
    ["RL RR", surround, [SL, SR]],
    ["SL SR", surround, [SL, SR]],
    ["5 6", surround, [SL, SR]],
    ["RL RR", wide, [BL, BR]],
    ["SL SR", wide, [SL, SR]],
    ["7 8", wide, [SL, SR]],
    ["5 6", wide, [BL, BR]],
    ["7 8", surround, []],
    ["3", stereo, []],
    ["1 2 3 4 5 6", surround, [ALL]],
    ["C LFE", surround, [FC, LFE]],
    ["L R C SUB SL SR", surround, [ALL]],
    ["L R C SUB RL RR", surround, [ALL]],
    ["l", surround, [FL]],
    ["RC", surround, []],
    ["L RC", surround, [FL]],
    ["C", stereo, [FC]],
  ])("reads %j as the right speakers", (line, speakers, expected) => {
    expect(apoLineChannels(line, speakers, true)).toEqual(expected);
  });

  it("keeps the rear pair apart from the surround pair of a file that has one", () => {
    expect(apoLineChannels("RL RR", surround, false)).toEqual([BL, BR]);
  });
});

describe("apoLineSaysAll", () => {
  it.each([
    [" all", true],
    ["ALL", true],
    ["L R", false],
    ["L R C SUB SL SR", false],
  ])("reads %j as %s", (line, expected) => {
    expect(apoLineSaysAll(line)).toBe(expected);
  });
});

describe("apoNamesSurroundPair", () => {
  it.each([
    [["Channel: L R", "Channel: SL SR"], true],
    [["Channel: sr"], true],
    [["Channel: RL RR", "# SL SR"], false],
    [["Channel: 7 8"], false],
  ])("reads %j as %s", (lines, expected) => {
    expect(apoNamesSurroundPair(lines)).toBe(expected);
  });
});

describe("apoChannelName", () => {
  it("writes the Equalizer APO name of each speaker", () => {
    expect([FL, FR, FC, LFE, SL, SR, BL, BR].map(apoChannelName)).toEqual([
      "L",
      "R",
      "C",
      "SUB",
      "SL",
      "SR",
      "RL",
      "RR",
    ]);
  });
});
