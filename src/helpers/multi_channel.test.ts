import type { ConfigEntryUI } from "@/helpers/config_entry_ui";
import {
  assignChannelSpeaker,
  canHoldChannels,
  changeChannelLayout,
  getAddablePositions,
  getChannelsLabel,
  getChannelSwap,
  getCombiningProviders,
  getComposableProtocol,
  getLayoutChannelLabelKey,
  getPosition,
  getRemovableChannels,
  getSpeakerChannelsLabel,
  getSpeakerField,
  getSpeakerMembers,
  getSpeakersOnChannels,
  groupSpeakerEntries,
  hasWideLayout,
  isSpeakerChannelEntry,
  suggestMultiChannelName,
} from "@/helpers/multi_channel";
import {
  ChannelLayout,
  ConfigEntryType,
  type OutputProtocol,
  type Player,
  type PlayerProtocolInfo,
  PlayerType,
  ProtocolRole,
  ProviderFeature,
  SpeakerChannel,
} from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  STEREO_LAYOUTS,
  WIDE_LAYOUTS,
} from "../../tests/fixtures/multiChannelLayouts";
import { outputProtocol } from "../../tests/fixtures/outputProtocol";

const { apiMock } = vi.hoisted(() => ({
  apiMock: { getProvider: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
}));

// the Sendspin provider combines speakers, the AirPlay provider does not
beforeEach(() => {
  apiMock.getProvider.mockImplementation((instanceId: string) => ({
    instance_id: instanceId,
    supported_features:
      instanceId === "sendspin"
        ? [ProviderFeature.CREATE_MULTI_CHANNEL_PLAYER]
        : [ProviderFeature.SYNC_PLAYERS],
  }));
});

describe("getCombiningProviders", () => {
  it("lists each provider of the player that combines speakers once", () => {
    expect(
      getCombiningProviders(
        speaker({
          protocols: [
            protocol("sendspin"),
            protocol("airplay"),
            protocol("sendspin", { protocol_id: "second" }),
          ],
        }),
      ),
    ).toEqual(["sendspin"]);
  });
});

describe("getComposableProtocol", () => {
  const native = () =>
    output("sendspin", { output_protocol_id: "native", is_native: true });

  it("offers the protocol behind an output when the server lists the player", () => {
    const sendspin = protocol("sendspin", { role: ProtocolRole.NATIVE });

    expect(
      getComposableProtocol(speaker({ protocols: [sendspin] }), native(), {
        sendspin: ["studio-right", "studio-left"],
      }),
    ).toBe(sendspin);
  });

  it("offers nothing when the server does not list the player for that provider", () => {
    const player = speaker();

    expect(
      getComposableProtocol(player, native(), { sendspin: ["studio-right"] }),
    ).toBeUndefined();
    expect(
      getComposableProtocol(player, native(), { airplay: ["studio-left"] }),
    ).toBeUndefined();
    expect(getComposableProtocol(player, native(), {})).toBeUndefined();
  });

  it("offers nothing on a provider that can not combine speakers, whatever is listed", () => {
    expect(
      getComposableProtocol(
        speaker({ protocols: [protocol("airplay")] }),
        output("airplay"),
        { airplay: ["studio-left"] },
      ),
    ).toBeUndefined();
  });
});

describe("isSpeakerChannelEntry", () => {
  it("knows the channel of a speaker of a multi-channel player", () => {
    const record = setRecord().entries;
    const keys = record
      .filter((e) => isSpeakerChannelEntry(e, record))
      .map((e) => e.key);

    expect(keys).toEqual([
      "speaker_1_channel_setting",
      "speaker_2_channel_setting",
    ]);
  });

  it("knows no channel without the state of its speaker, or on another protocol", () => {
    const channel = entry("speaker_1_channel_setting");
    const elsewhere = entry("speaker_1_state", { category: "protocol_other" });

    expect(isSpeakerChannelEntry(channel, [channel])).toBe(false);
    expect(isSpeakerChannelEntry(channel, [channel, elsewhere])).toBe(false);
  });
});

describe("getSpeakerField", () => {
  it("names the field a speaker entry holds", () => {
    expect(getSpeakerField("speaker_2_output_delay")).toBe("output_delay");
    expect(getSpeakerField("multi_channel_group_id")).toBeUndefined();
  });
});

describe("suggestMultiChannelName", () => {
  it("names the pair after the words both speakers start with", () => {
    expect(suggestMultiChannelName("Studio left", "studio Right")).toBe(
      "Studio",
    );
    expect(
      suggestMultiChannelName("Attic speaker one", "Attic speaker 2"),
    ).toBe("Attic speaker");
  });

  it("suggests nothing for speakers that share no first word", () => {
    expect(suggestMultiChannelName("Left speaker", "Right speaker")).toBe("");
  });

  it("takes the words every speaker starts with, or the name of a single one", () => {
    expect(
      suggestMultiChannelName("Studio left", "Studio right", "Studio sub"),
    ).toBe("Studio");
    expect(
      suggestMultiChannelName("Studio left", "Studio right", "Subwoofer"),
    ).toBe("");
    expect(suggestMultiChannelName("  Desk   speaker ")).toBe("Desk speaker");
    expect(suggestMultiChannelName()).toBe("");
  });
});

describe("assignChannelSpeaker", () => {
  const { FRONT_LEFT, FRONT_RIGHT, LFE } = SpeakerChannel;

  it("puts a speaker on a free channel", () => {
    expect(assignChannelSpeaker({ [FRONT_LEFT]: "a" }, LFE, "b")).toEqual({
      [FRONT_LEFT]: "a",
      [LFE]: "b",
    });
  });

  it("swaps a speaker with the one on the channel it moves to", () => {
    expect(
      assignChannelSpeaker(
        { [FRONT_LEFT]: "a", [FRONT_RIGHT]: "b" },
        FRONT_RIGHT,
        "a",
      ),
    ).toEqual({ [FRONT_LEFT]: "b", [FRONT_RIGHT]: "a" });
  });

  it("leaves the channel of a speaker that moves to a free one empty", () => {
    const speakers = assignChannelSpeaker({ [FRONT_LEFT]: "a" }, LFE, "a");
    expect(speakers[FRONT_LEFT]).toBeUndefined();
    expect(speakers[LFE]).toBe("a");
  });

  it("keeps a speaker on both channels it can play together", () => {
    expect(
      assignChannelSpeaker(
        { [FRONT_LEFT]: "a", [FRONT_RIGHT]: "b" },
        FRONT_RIGHT,
        "a",
        in2_1,
      ),
    ).toEqual({ [FRONT_LEFT]: "a", [FRONT_RIGHT]: "a" });
  });

  it("takes a speaker off both channels when it can not play the third with them", () => {
    expect(
      assignChannelSpeaker(
        { [FRONT_LEFT]: "a", [FRONT_RIGHT]: "a", [LFE]: "b" },
        LFE,
        "a",
        in2_1,
      ),
    ).toEqual({ [FRONT_LEFT]: "b", [LFE]: "a" });
  });

  it("swaps no speaker onto channels it can not play together", () => {
    expect(
      assignChannelSpeaker(
        { [FRONT_LEFT]: "b", [FRONT_RIGHT]: "b", [LFE]: "a" },
        FRONT_LEFT,
        "a",
        in2_1,
      ),
    ).toEqual({ [FRONT_LEFT]: "a", [FRONT_RIGHT]: "b" });
  });

  it("asks for each speaker what it can play, the one that is swapped too", () => {
    const { FRONT_CENTER } = SpeakerChannel;
    const onlyB = (playerId: string) => playerId === "b";
    const speakers = {
      [FRONT_LEFT]: "a",
      [FRONT_RIGHT]: "b",
      [FRONT_CENTER]: "b",
    };

    // "a" can not play two, but "b" can have the channel it leaves next to its other one
    expect(assignChannelSpeaker(speakers, FRONT_CENTER, "a", onlyB)).toEqual({
      [FRONT_LEFT]: "b",
      [FRONT_RIGHT]: "b",
      [FRONT_CENTER]: "a",
    });
    expect(
      assignChannelSpeaker(speakers, FRONT_CENTER, "a", () => false),
    ).toEqual({ [FRONT_RIGHT]: "b", [FRONT_CENTER]: "a" });
  });

  function in2_1(_: string, channels: readonly SpeakerChannel[]) {
    return canHoldChannels(ChannelLayout.LAYOUT_2_1, channels);
  }
});

describe("getLayoutChannelLabelKey", () => {
  const { FRONT_CENTER, FRONT_LEFT, FRONT_RIGHT, LFE } = SpeakerChannel;

  it("names the only speaker beside a subwoofer a speaker", () => {
    expect(getLayoutChannelLabelKey([FRONT_CENTER, LFE], FRONT_CENTER)).toBe(
      "settings.multi_channel.main_speaker",
    );
    expect(getLayoutChannelLabelKey([FRONT_CENTER, LFE], LFE)).toBe(
      "settings.multi_channel.channels.lfe",
    );
  });

  it("names every channel of the other layouts", () => {
    expect(
      [FRONT_LEFT, FRONT_RIGHT].map((channel) =>
        getLayoutChannelLabelKey([FRONT_LEFT, FRONT_RIGHT], channel),
      ),
    ).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.channels.front_right",
    ]);
    expect(
      [FRONT_LEFT, FRONT_RIGHT, LFE].map((channel) =>
        getLayoutChannelLabelKey([FRONT_LEFT, FRONT_RIGHT, LFE], channel),
      ),
    ).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.channels.lfe",
    ]);
  });

  it("names the center of a layout with more speakers a channel", () => {
    expect(
      getLayoutChannelLabelKey(
        [FRONT_LEFT, FRONT_RIGHT, FRONT_CENTER, LFE],
        FRONT_CENTER,
      ),
    ).toBe("settings.multi_channel.channels.front_center");
  });
});

describe("changeChannelLayout", () => {
  const { FRONT_CENTER, FRONT_LEFT, FRONT_RIGHT, LFE } = SpeakerChannel;
  const STEREO = [FRONT_LEFT, FRONT_RIGHT];
  const SPEAKER_SUB = [FRONT_CENTER, LFE];
  const STEREO_SUB = [FRONT_LEFT, FRONT_RIGHT, LFE];

  it("keeps every speaker on a channel the new layout has", () => {
    expect(
      changeChannelLayout(
        { [FRONT_LEFT]: "a", [FRONT_RIGHT]: "b" },
        STEREO_SUB,
        "a",
      ),
    ).toEqual({ [FRONT_LEFT]: "a", [FRONT_RIGHT]: "b" });
  });

  it("puts the speaker that stays on the first free channel", () => {
    expect(
      changeChannelLayout(
        { [FRONT_LEFT]: "a", [FRONT_RIGHT]: "b", [LFE]: "c" },
        SPEAKER_SUB,
        "b",
      ),
    ).toEqual({ [FRONT_CENTER]: "b", [LFE]: "c" });
  });

  it("puts the speaker that stays on the first channel when none is free", () => {
    expect(
      changeChannelLayout(
        { [FRONT_LEFT]: "a", [FRONT_RIGHT]: "b", [LFE]: "c" },
        STEREO,
        "c",
      ),
    ).toEqual({ [FRONT_LEFT]: "c", [FRONT_RIGHT]: "b" });
  });

  it("keeps a speaker on two channels only where the new layout lets it", () => {
    const speakers = {
      [FRONT_LEFT]: "a",
      [FRONT_RIGHT]: "a",
      [FRONT_CENTER]: "b",
      [LFE]: "b",
    };

    expect(
      changeChannelLayout(speakers, STEREO_SUB, "a", (_, channels) =>
        canHoldChannels(ChannelLayout.LAYOUT_2_1, channels),
      ),
    ).toEqual({ [FRONT_LEFT]: "a", [FRONT_RIGHT]: "a", [LFE]: "b" });
    expect(
      changeChannelLayout(speakers, STEREO, "a", (_, channels) =>
        canHoldChannels(ChannelLayout.STEREO, channels),
      ),
    ).toEqual({ [FRONT_LEFT]: "a" });
  });
});

describe("getSpeakerMembers", () => {
  it("lists each speaker once in the order of the channels, with a list for two", () => {
    const { BACK_LEFT, FRONT_CENTER, FRONT_LEFT, LFE, SIDE_LEFT } =
      SpeakerChannel;

    const members = getSpeakerMembers({
      [BACK_LEFT]: "back",
      [SIDE_LEFT]: "side",
      [LFE]: "center",
      [FRONT_CENTER]: "center",
      [FRONT_LEFT]: "left",
    });

    expect(Object.entries(members)).toEqual([
      ["left", FRONT_LEFT],
      ["center", [FRONT_CENTER, LFE]],
      ["side", SIDE_LEFT],
      ["back", BACK_LEFT],
    ]);
  });
});

describe("canHoldChannels", () => {
  const { FRONT_CENTER, FRONT_LEFT, FRONT_RIGHT, LFE, SIDE_LEFT } =
    SpeakerChannel;
  const { LAYOUT_1_1, LAYOUT_2_1, LAYOUT_3_1, LAYOUT_5_1, STEREO, UNKNOWN } =
    ChannelLayout;

  it.each([
    [LAYOUT_2_1, [LFE], true],
    [LAYOUT_2_1, [FRONT_LEFT, FRONT_RIGHT], true],
    // the server has no pick for these on a stereo stream
    [LAYOUT_2_1, [FRONT_RIGHT, FRONT_LEFT], false],
    [LAYOUT_2_1, [FRONT_LEFT, LFE], false],
    // one speaker is no set
    [STEREO, [FRONT_LEFT, FRONT_RIGHT], false],
    [LAYOUT_1_1, [FRONT_CENTER, LFE], false],
    [UNKNOWN, [FRONT_LEFT, FRONT_RIGHT], false],
    [LAYOUT_3_1, [FRONT_CENTER, LFE], true],
    [LAYOUT_5_1, [FRONT_LEFT, SIDE_LEFT], true],
  ])("in %s on %j: %s", (layout, channels, expected) => {
    expect(canHoldChannels(layout, channels)).toBe(expected);
  });
});

describe("hasWideLayout", () => {
  it("knows a provider that offers more than 2.1", () => {
    expect(hasWideLayout(STEREO_LAYOUTS)).toBe(false);
    expect(hasWideLayout({})).toBe(false);
    expect(hasWideLayout(WIDE_LAYOUTS)).toBe(true);
  });
});

describe("getChannelsLabel", () => {
  it("names every channel of a speaker, a channel without a name by its value", () => {
    const { FRONT_CENTER, LFE, TOP_CENTER } = SpeakerChannel;

    expect(getChannelsLabel([FRONT_CENTER, LFE])).toBe("Center + Subwoofer");
    expect(getChannelsLabel([TOP_CENTER])).toBe("top_center");
  });

  it("names more than two channels by the layout they make up", () => {
    const {
      BACK_LEFT,
      BACK_RIGHT,
      FRONT_CENTER,
      FRONT_LEFT,
      FRONT_RIGHT,
      LFE,
    } = SpeakerChannel;
    const wide = Object.entries(WIDE_LAYOUTS).filter(
      ([layout, channels]) =>
        channels.length > 2 && layout !== ChannelLayout.LAYOUT_7_1,
    );

    expect(wide.map(([, channels]) => getChannelsLabel(channels))).toEqual([
      "2.1",
      "3.0",
      "3.1",
      "4.0",
      "4.1",
      "5.0",
      "5.1",
    ]);
    // the pairs are as short by their channels
    expect(getChannelsLabel([FRONT_LEFT, FRONT_RIGHT])).toBe("Left + Right");
    expect(getChannelsLabel([FRONT_CENTER, BACK_LEFT, BACK_RIGHT])).toBe(
      "Center + Rear left + Rear right",
    );
  });
});

describe("getSpeakerChannelsLabel", () => {
  const speakerOn = (value: string) => ({
    channel: entry("speaker_1_channel_setting", {
      value,
      options: [
        { title: "Center + subwoofer", value: "front_center||lfe" },
        { title: null, value: "front_left||side_left" },
      ] as ConfigEntryUI["options"],
    }),
  });

  it("uses the title of the server, else the names of the channels", () => {
    expect(getSpeakerChannelsLabel(speakerOn("front_center||lfe"))).toBe(
      "Center + subwoofer",
    );
    expect(getSpeakerChannelsLabel(speakerOn("front_left||side_left"))).toBe(
      "Left + Surround left",
    );
    expect(getSpeakerChannelsLabel(speakerOn("lfe||front_center"))).toBe(
      "Subwoofer + Center",
    );
  });

  it("is empty for a speaker without a channel", () => {
    expect(getSpeakerChannelsLabel({})).toBe("");
  });
});

describe("getPosition", () => {
  it("knows the channels of one position, in any order", () => {
    const { FRONT_CENTER, LFE, SIDE_LEFT, SIDE_RIGHT } = SpeakerChannel;

    expect(getPosition([LFE])).toBe("subwoofer");
    expect(getPosition([SIDE_RIGHT, SIDE_LEFT])).toBe("side");
    expect(getPosition([SIDE_LEFT])).toBeUndefined();
    expect(getPosition([FRONT_CENTER, LFE])).toBeUndefined();
  });
});

describe("getAddablePositions", () => {
  const {
    LAYOUT_1_1,
    LAYOUT_2_1,
    LAYOUT_3_0,
    LAYOUT_3_1,
    LAYOUT_4_0,
    LAYOUT_4_1,
    LAYOUT_5_0,
    LAYOUT_5_1,
    LAYOUT_7_1,
    STEREO,
  } = ChannelLayout;

  it.each([
    [STEREO, ["subwoofer"]],
    [LAYOUT_2_1, []],
    [LAYOUT_1_1, []],
  ])("adds to %s up to 2.1: %j", (layout, positions) => {
    expect(getAddablePositions(STEREO_LAYOUTS, layout)).toEqual(positions);
  });

  it.each([
    [STEREO, ["center", "subwoofer", "side"]],
    [LAYOUT_1_1, ["front"]],
    [LAYOUT_2_1, ["center", "side"]],
    [LAYOUT_3_0, ["subwoofer", "side"]],
    [LAYOUT_3_1, ["side"]],
    [LAYOUT_4_0, ["center", "subwoofer"]],
    [LAYOUT_4_1, ["center"]],
    [LAYOUT_5_0, ["subwoofer"]],
    [LAYOUT_5_1, ["back"]],
    [LAYOUT_7_1, []],
  ])("adds to %s up to 7.1: %j", (layout, positions) => {
    expect(getAddablePositions(WIDE_LAYOUTS, layout)).toEqual(positions);
  });

  it("adds nothing to a layout the provider does not list", () => {
    expect(getAddablePositions({}, STEREO)).toEqual([]);
    expect(
      getAddablePositions(
        { [STEREO]: STEREO_LAYOUTS[STEREO] } as typeof STEREO_LAYOUTS,
        STEREO,
      ),
    ).toEqual([]);
    expect(getAddablePositions(STEREO_LAYOUTS, LAYOUT_5_1)).toEqual([]);
  });
});

describe("getRemovableChannels", () => {
  const FRONT = "front_left||front_right";
  const SIDES = ["side_left", "side_right"];
  const BACKS = ["back_left", "back_right"];
  const FIVE = ["front_left", "front_right", "front_center", "lfe", ...SIDES];

  it.each([
    [["front_left", "front_right", "lfe"], [["lfe"]]],
    // one speaker alone is no set: taking the player apart is the way
    [[FRONT, "lfe"], []],
    [["front_center", "lfe"], []],
    [["front_left", "front_right"], []],
  ])("lets go of %j up to 2.1: %j", (channels, removable) => {
    expect(getRemovableChannels(STEREO_LAYOUTS, set(...channels))).toEqual(
      removable,
    );
  });

  it.each([
    [["front_left", "front_right", "front_center"], [["front_center"]]],
    // a center with a subwoofer is a set, so the front pair can go as well
    [
      ["front_left", "front_right", "front_center", "lfe"],
      [["front_left", "front_right"], ["front_center"], ["lfe"]],
    ],
    [["front_left", "front_right", ...SIDES], [SIDES]],
    [FIVE, [["front_center"], ["lfe"], SIDES]],
    // there is no 7.1 without its surround pair, its center or its subwoofer
    [[...FIVE, ...BACKS], [BACKS]],
    // three stereo speakers: each goes with everything it plays
    [
      [FRONT, "front_center||lfe", "side_left||side_right"],
      [["front_center", "lfe"], SIDES],
    ],
    // two speakers that each play the front and the surround of their side
    [
      [
        "front_left||side_left",
        "front_right||side_right",
        "front_center",
        "lfe",
      ],
      [["front_left", "front_right", ...SIDES], ["front_center"], ["lfe"]],
    ],
    // without the surround pair the left speaker would be left with a split 2.1 has not
    [["front_left||lfe", "front_right", ...SIDES], []],
  ])("lets go of %j up to 7.1: %j", (channels, removable) => {
    expect(getRemovableChannels(WIDE_LAYOUTS, set(...channels))).toEqual(
      removable,
    );
  });

  it("lets nothing go without the layouts of the provider", () => {
    expect(getRemovableChannels({}, set(...FIVE))).toEqual([]);
  });

  it("does not depend on the numbers of the speakers", () => {
    expect(
      getRemovableChannels(WIDE_LAYOUTS, set(...[...FIVE].reverse())),
    ).toEqual(getRemovableChannels(WIDE_LAYOUTS, set(...FIVE)));
  });

  /** The entries of a set with a speaker on each of these channels. */
  function set(...channels: string[]): ConfigEntryUI[] {
    return channels.flatMap((channel, index) =>
      speakerEntries(index + 1, `Speaker ${index + 1}`, channel, "online"),
    );
  }
});

describe("getSpeakersOnChannels", () => {
  const { FRONT_CENTER, LFE, SIDE_LEFT, SIDE_RIGHT } = SpeakerChannel;
  const entries = [
    ...setRecord().entries,
    ...speakerEntries(3, "Studio center", "front_center||lfe", "online"),
    ...speakerEntries(4, "Studio surround right", "side_right", "online"),
    ...speakerEntries(5, "Studio surround left", "side_left", "online"),
  ];

  it("finds the speakers that play the channels together", () => {
    const numbers = (channels: SpeakerChannel[]) =>
      getSpeakersOnChannels(entries, channels).map((s) => s.number);

    expect(numbers([SIDE_LEFT, SIDE_RIGHT])).toEqual([5, 4]);
    expect(numbers([FRONT_CENTER, LFE])).toEqual([3]);
  });

  it("finds none for channels a speaker plays with others, or nobody plays", () => {
    expect(getSpeakersOnChannels(entries, [LFE])).toEqual([]);
    expect(
      getSpeakersOnChannels(entries, [SIDE_LEFT, SpeakerChannel.BACK_LEFT]),
    ).toEqual([]);
  });
});

describe("groupSpeakerEntries", () => {
  it("leaves out a speaker the server sends no state or no channel for", () => {
    const entries = [
      entry("speaker_1_state", { type: ConfigEntryType.LABEL }),
      entry("speaker_1_output_delay"),
      entry("speaker_2_channel_setting", { value: "front_left" }),
      entry("buffer"),
    ];

    expect(groupSpeakerEntries(entries, entries)).toEqual({
      speakers: [],
      others: entries,
    });
  });

  it("groups the entries of each speaker in the order of their channels", () => {
    const record = setRecord();

    const { speakers, others } = groupSpeakerEntries(
      record.entries,
      record.visible,
    );

    expect(others.map((e) => e.key)).toEqual(["note"]);
    expect(
      speakers.map(({ number, name, online }) => ({ number, name, online })),
    ).toEqual([
      { number: 2, name: "Studio left", online: false },
      { number: 1, name: "Studio right", online: true },
    ]);
    // the row names the speaker and says it is online; an offline one says what it means
    expect(speakers[0].entries.map((e) => e.key)).toEqual([
      "speaker_2_state",
      "speaker_2_channel_setting",
      "speaker_2_output_delay",
    ]);
    expect(speakers[1].entries.map((e) => e.key)).toEqual([
      "speaker_1_channel_setting",
      "speaker_1_output_delay",
    ]);
    expect(speakers[1].channel?.key).toBe("speaker_1_channel_setting");
  });

  it("tells a speaker that can not play its channels from one that is offline", () => {
    const entries = [
      ...speakerEntries(1, "Studio left", "front_left", "offline"),
      ...speakerEntries(2, "Studio", "front_center||lfe", "unsupported"),
    ];

    const { speakers } = groupSpeakerEntries(entries, entries);

    expect(
      speakers.map(({ online, unsupported }) => ({ online, unsupported })),
    ).toEqual([
      { online: false, unsupported: false },
      { online: false, unsupported: true },
    ]);
    // the row says why the speaker does not play
    expect(speakers[1].entries[0].key).toBe("speaker_2_state");
  });

  it("follows a channel picked but not saved yet", () => {
    const record = setRecord();
    record.entries.find((e) => e.key === "speaker_1_channel_setting")!.value =
      "front_left";
    record.entries.find((e) => e.key === "speaker_2_channel_setting")!.value =
      "front_right";

    expect(
      groupSpeakerEntries(record.entries, record.visible).speakers.map(
        (s) => s.number,
      ),
    ).toEqual([1, 2]);
  });

  it("orders speakers by their channels when each offers its own choices", () => {
    // a stereo speaker with a subwoofer that takes one channel only
    const entries = [
      ...speakerEntries(1, "Studio sub", "lfe", "online", [
        { title: "Subwoofer", value: "lfe" },
      ]),
      ...speakerEntries(2, "Studio", "front_left||front_right", "online", [
        { title: "Left + right", value: "front_left||front_right" },
        { title: "Center", value: "front_center" },
      ]),
    ];

    expect(
      groupSpeakerEntries(entries, entries).speakers.map((s) => s.number),
    ).toEqual([2, 1]);
  });

  it("shows the side pair before the rear pair in a multi-channel set", () => {
    const entries = [
      ...speakerEntries(1, "Rear", "back_left", "online"),
      ...speakerEntries(2, "Surround", "side_left||side_right", "online"),
      ...speakerEntries(3, "Subwoofer", "lfe", "online"),
    ];

    expect(
      groupSpeakerEntries(entries, entries).speakers.map((s) => s.number),
    ).toEqual([3, 2, 1]);
  });

  it("leaves the name empty while the server sends none", () => {
    const entries = [
      entry("speaker_1_state", { type: ConfigEntryType.LABEL }),
      entry("speaker_1_channel_setting", { value: "front_left" }),
    ];

    expect(groupSpeakerEntries(entries, entries).speakers[0].name).toBe("");
  });
});

describe("getChannelSwap", () => {
  it("moves the speaker on the channel picked to the channel left behind", () => {
    const record = setRecord();
    const { speakers } = groupSpeakerEntries(record.entries, record.visible);
    const [onLeft, onRight] = speakers;

    expect(getChannelSwap(speakers, onRight.channel!, "front_left")).toEqual({
      entry: onLeft.channel,
      value: "front_right",
    });
  });

  it("changes nothing for another entry or a channel no other speaker has", () => {
    const record = setRecord();
    const { speakers } = groupSpeakerEntries(record.entries, record.visible);
    const delay = record.entries.find(
      (e) => e.key === "speaker_1_output_delay",
    )!;

    expect(getChannelSwap(speakers, delay, 100)).toBeUndefined();
    expect(
      getChannelSwap(speakers, speakers[0].channel!, "front_left"),
    ).toBeUndefined();
  });

  it("swaps a speaker on left and right with the subwoofer", () => {
    const entries = stereoWithSubwoofer();
    const [stereo, subwoofer] = groupSpeakerEntries(entries, entries).speakers;

    expect(getChannelSwap([stereo, subwoofer], stereo.channel!, "lfe")).toEqual(
      { entry: subwoofer.channel, value: "front_left||front_right" },
    );
    expect(
      getChannelSwap(
        [stereo, subwoofer],
        subwoofer.channel!,
        "front_left||front_right",
      ),
    ).toEqual({ entry: stereo.channel, value: "lfe" });
  });

  it("changes only the speaker that picks a choice no other speaker has", () => {
    const entries = stereoWithSubwoofer();
    const [stereo, subwoofer] = groupSpeakerEntries(entries, entries).speakers;

    expect(
      getChannelSwap([stereo, subwoofer], stereo.channel!, "front_center"),
    ).toBeUndefined();
  });

  /** The entries of a stereo speaker with a subwoofer, which both take two channels. */
  function stereoWithSubwoofer(): ConfigEntryUI[] {
    const options = [
      { title: "Left + right", value: "front_left||front_right" },
      { title: "Center", value: "front_center" },
      { title: "Subwoofer", value: "lfe" },
    ];
    return [
      ...speakerEntries(
        1,
        "Studio",
        "front_left||front_right",
        "online",
        options,
      ),
      ...speakerEntries(2, "Studio sub", "lfe", "online", [
        options[0],
        options[2],
      ]),
    ];
  }
});

/**
 * The entries of the protocol of a stereo pair: speaker 1 on the right and online,
 * speaker 2 on the left and offline, and one entry of the protocol itself.
 */
function setRecord(): { entries: ConfigEntryUI[]; visible: ConfigEntryUI[] } {
  const entries = [
    entry("note", { type: ConfigEntryType.LABEL }),
    ...speakerEntries(1, "Studio right", "front_right", "online"),
    ...speakerEntries(2, "Studio left", "front_left", "offline"),
  ];
  return { entries, visible: entries.filter((e) => !e.hidden) };
}

function speakerEntries(
  number: number,
  name: string,
  channel: string,
  state: string,
  options = [
    { title: "Left", value: "front_left" },
    { title: "Right", value: "front_right" },
  ],
): ConfigEntryUI[] {
  return [
    entry(`speaker_${number}_state`, {
      type: ConfigEntryType.LABEL,
      default_value: state,
    }),
    entry(`speaker_${number}_display_name`, {
      type: ConfigEntryType.LABEL,
      label: "Speaker",
      value: name,
    }),
    entry(`speaker_${number}_channel_setting`, {
      value: channel,
      default_value: channel,
      options,
    }),
    entry(`speaker_${number}_output_delay`, {
      type: ConfigEntryType.INTEGER,
      value: 0,
    }),
  ];
}

function entry(key: string, overrides: Partial<ConfigEntryUI> = {}) {
  return {
    key,
    type: ConfigEntryType.STRING,
    label: key,
    default_value: null,
    required: false,
    options: [],
    category: "protocol_sendspin",
    ...overrides,
  } as ConfigEntryUI;
}

function speaker(overrides: Partial<Player> = {}): Player {
  return {
    player_id: "studio-left",
    type: PlayerType.PLAYER,
    available: true,
    needs_setup: false,
    private: false,
    protocols: [protocol("sendspin", { role: ProtocolRole.NATIVE })],
    output_protocols: [
      output("sendspin", { output_protocol_id: "native", is_native: true }),
    ],
    ...overrides,
  } as Player;
}

function protocol(
  domain: string,
  overrides: Partial<PlayerProtocolInfo> = {},
): PlayerProtocolInfo {
  return {
    protocol_id: `${domain}-id`,
    domain,
    provider: domain,
    role: ProtocolRole.AUDIO,
    available: true,
    active: false,
    ...overrides,
  };
}

function output(
  domain: string,
  overrides: Partial<OutputProtocol> = {},
): OutputProtocol {
  return outputProtocol({
    output_protocol_id: domain,
    name: domain,
    protocol_domain: domain,
    ...overrides,
  });
}
