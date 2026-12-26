import MultiChannelLayoutChoice from "@/components/MultiChannelLayoutChoice.vue";
import MultiChannelPlayerDialog from "@/components/MultiChannelPlayerDialog.vue";
import type {
  MultiChannelLayouts,
  SpeakerChannelCounts,
} from "@/helpers/multi_channel";
import {
  ChannelLayout,
  type Player,
  type PlayerProtocolInfo,
  ProtocolRole,
  SpeakerChannel,
} from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STEREO_LAYOUTS, WIDE_LAYOUTS } from "../fixtures/multiChannelLayouts";

const { apiMock, createMultiChannelPlayer, storeMock } = vi.hoisted(() => ({
  apiMock: {
    getMultiChannelCandidateChannelCounts: vi.fn(),
    players: {} as Record<string, Player>,
  },
  createMultiChannelPlayer: vi.fn(),
  storeMock: {
    dialogActive: false,
  },
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

vi.mock("@/helpers/player_settings_actions", () => ({
  createMultiChannelPlayer,
  getOutputName: (protocol: PlayerProtocolInfo) => protocol.domain,
}));

vi.mock("@/helpers/players", () => ({
  getChannelLayoutLabel: (layout: ChannelLayout) => `layout ${layout}`,
  getPlayerDisplayName: (player: Player) => player.name,
}));

const passthroughStub = { template: "<div><slot /></div>" };
// the real dialog only mounts its content while it is open, so the stub does too
const DialogStub = {
  props: ["open"],
  emits: ["update:open"],
  template: `<div v-if="open" class="multi-channel-dialog"><slot /></div>`,
};
const ButtonStub = {
  props: ["disabled", "loading"],
  template: `<button :disabled="disabled || loading"><slot /></button>`,
};
const InputStub = {
  props: ["modelValue"],
  emits: ["update:modelValue"],
  template: `
    <input
      :value="modelValue"
      @input="$emit('update:modelValue', $event.target.value)"
    />
  `,
};
const SelectStub = {
  name: "Select",
  props: ["modelValue", "disabled"],
  emits: ["update:modelValue"],
  template: `<div class="select"><slot /></div>`,
};
const SelectItemStub = {
  name: "SelectItem",
  props: ["value", "disabled"],
  template: `<div class="option"><slot /></div>`,
};

function mountDialog() {
  return mount(MultiChannelPlayerDialog, {
    global: {
      mocks: {
        // the arguments show in the text, so a test can read the names back
        $t: (key: string, args?: unknown[]) =>
          args ? `${key}(${args.join(",")})` : key,
      },
      stubs: {
        Button: ButtonStub,
        Dialog: DialogStub,
        DialogContent: passthroughStub,
        DialogDescription: passthroughStub,
        DialogFooter: passthroughStub,
        DialogHeader: passthroughStub,
        DialogTitle: passthroughStub,
        Input: InputStub,
        Label: passthroughStub,
        Select: SelectStub,
        SelectContent: passthroughStub,
        SelectItem: SelectItemStub,
        SelectTrigger: passthroughStub,
        SelectValue: passthroughStub,
      },
    },
  });
}

describe("MultiChannelPlayerDialog", () => {
  // the dialog is mounted once for the whole app and unsubscribes on unmount, so a
  // leaked instance would answer the next test's event as well
  enableAutoUnmount(afterEach);

  const onCreated = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    storeMock.dialogActive = false;
    // the office speaker is available, but the server does not list it
    apiMock.players = Object.fromEntries(
      [
        speaker("studio-left", "Studio left"),
        speaker("studio-right", "Studio right"),
        speaker("attic", "Attic"),
        speaker("office", "Office"),
      ].map((player) => [player.player_id, player]),
    );
    apiMock.getMultiChannelCandidateChannelCounts.mockResolvedValue(
      stereoSpeakers("studio-right", "studio-left", "attic"),
    );
    createMultiChannelPlayer.mockResolvedValue({ player_id: "studio" });
  });

  it("opens with this speaker on the left and the other speakers to pick from", async () => {
    const wrapper = mountDialog();
    expect(wrapper.find(".multi-channel-dialog").exists()).toBe(false);

    await openDialog();

    expect(wrapper.find(".multi-channel-dialog").exists()).toBe(true);
    expect(storeMock.dialogActive).toBe(true);
    expect(apiMock.getMultiChannelCandidateChannelCounts).toHaveBeenCalledWith(
      "sendspin",
    );
    // the layouts the server lists, in its order, on the first one
    expect(layoutChoice(wrapper)).toEqual({
      picked: ChannelLayout.STEREO,
      offered: [
        ChannelLayout.STEREO,
        ChannelLayout.LAYOUT_2_1,
        ChannelLayout.LAYOUT_1_1,
      ],
    });
    expect(channelRows(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.this_speaker(Studio left)",
      "settings.multi_channel.channels.front_right",
      "select",
    ]);
    // this speaker, to move it to the row, then what the server lists without this
    // speaker, in the order of their names
    expect(offeredSpeakers(wrapper)).toEqual([
      "studio-left",
      "attic",
      "studio-right",
    ]);
    expect(
      wrapper.find('[data-testid="multi-channel-no-speakers"]').exists(),
    ).toBe(false);
    expect(createButton(wrapper).attributes("disabled")).toBeDefined();
  });

  it("offers nothing and says nothing while the list loads", async () => {
    let answer: (counts: SpeakerChannelCounts) => void = () => undefined;
    apiMock.getMultiChannelCandidateChannelCounts.mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)),
    );
    const wrapper = mountDialog();
    await openDialog();

    expect(offeredSpeakers(wrapper)).toEqual(["studio-left"]);
    expect(
      wrapper.find('[data-testid="multi-channel-no-speakers"]').exists(),
    ).toBe(false);
    expect(speakerPickers(wrapper)[0].props("disabled")).toBe(true);

    answer(stereoSpeakers("attic"));
    await flushPromises();
    expect(offeredSpeakers(wrapper)).toEqual(["studio-left", "attic"]);
  });

  it("offers the list of the latest opening when an earlier one answers late", async () => {
    let answerFirst: (counts: SpeakerChannelCounts) => void = () => undefined;
    apiMock.getMultiChannelCandidateChannelCounts
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce(stereoSpeakers("attic"));
    const wrapper = mountDialog();
    await openDialog();
    await openDialog();

    answerFirst(stereoSpeakers("studio-right", "attic"));
    await flushPromises();

    expect(offeredSpeakers(wrapper)).toEqual(["studio-left", "attic"]);
  });

  it("names the player after both speakers and creates it with a channel for each", async () => {
    const wrapper = mountDialog();
    await openDialog();

    await pickSpeaker(wrapper, "studio-right");
    expect(wrapper.get("input").element.value).toBe("Studio");
    expect(createButton(wrapper).attributes("disabled")).toBeUndefined();

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).toHaveBeenCalledWith(
      "sendspin",
      "Studio",
      {
        "studio-left": SpeakerChannel.FRONT_LEFT,
        "studio-right": SpeakerChannel.FRONT_RIGHT,
      },
    );
    expect(wrapper.find(".multi-channel-dialog").exists()).toBe(false);
    expect(onCreated).toHaveBeenCalledWith("studio");
  });

  it("swaps the channels of the two speakers", async () => {
    const wrapper = mountDialog();
    await openDialog();
    await pickSpeaker(wrapper, "studio-right");

    await wrapper.get('[data-testid="multi-channel-swap"]').trigger("click");

    expect(channelRows(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "select",
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.this_speaker(Studio left)",
    ]);
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(createMultiChannelPlayer).toHaveBeenCalledWith(
      "sendspin",
      "Studio",
      {
        "studio-left": SpeakerChannel.FRONT_RIGHT,
        "studio-right": SpeakerChannel.FRONT_LEFT,
      },
    );
  });

  it("keeps a name the user typed when another speaker is picked", async () => {
    const wrapper = mountDialog();
    await openDialog();
    await pickSpeaker(wrapper, "studio-right");

    await wrapper.get("input").setValue("  Loft  ");
    await pickSpeaker(wrapper, "attic");
    expect(wrapper.get("input").element.value).toBe("  Loft  ");

    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(createMultiChannelPlayer).toHaveBeenCalledWith("sendspin", "Loft", {
      "studio-left": SpeakerChannel.FRONT_LEFT,
      attic: SpeakerChannel.FRONT_RIGHT,
    });
  });

  it("creates nothing without a name", async () => {
    const wrapper = mountDialog();
    await openDialog();
    await pickSpeaker(wrapper, "attic");
    // the speakers share no first word, so the user names the player
    expect(wrapper.get("input").element.value).toBe("");

    await wrapper.get("input").setValue("   ");
    expect(createButton(wrapper).attributes("disabled")).toBeDefined();
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).not.toHaveBeenCalled();
  });

  it("keeps the layout as it is while the player is created", async () => {
    let answer: (player?: Player) => void = () => undefined;
    createMultiChannelPlayer.mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)),
    );
    const wrapper = mountDialog();
    await openDialog();
    await pickSpeaker(wrapper, "studio-right");
    expect(layoutSelect(wrapper).props("disabled")).toBe(false);

    await wrapper.get("form").trigger("submit");
    expect(layoutSelect(wrapper).props("disabled")).toBe(true);

    answer();
    await flushPromises();
    expect(layoutSelect(wrapper).props("disabled")).toBe(false);
  });

  it("stays open when the server refuses, to change the choice", async () => {
    createMultiChannelPlayer.mockResolvedValueOnce(undefined);
    const wrapper = mountDialog();
    await openDialog();
    await pickSpeaker(wrapper, "studio-right");

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).toHaveBeenCalledOnce();
    expect(wrapper.find(".multi-channel-dialog").exists()).toBe(true);
    expect(onCreated).not.toHaveBeenCalled();
    expect(createButton(wrapper).attributes("disabled")).toBeUndefined();
  });

  it.each([
    [
      "lists only this speaker",
      () => Promise.resolve(stereoSpeakers("studio-left")),
    ],
    ["can not answer", () => Promise.reject(new Error("Refused"))],
  ])(
    "says so when no other speaker can join, as the server %s",
    async (_, answer) => {
      apiMock.getMultiChannelCandidateChannelCounts.mockImplementationOnce(
        answer,
      );
      const wrapper = mountDialog();
      await openDialog();

      expect(offeredSpeakers(wrapper)).toEqual(["studio-left"]);
      expect(
        wrapper.find('[data-testid="multi-channel-no-speakers"]').exists(),
      ).toBe(true);
      expect(speakerPickers(wrapper)[0].props("disabled")).toBe(true);
    },
  );

  it("makes a stereo pair with a subwoofer, named after the main speakers", async () => {
    const wrapper = mountDialog();
    await openDialog();

    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    expect(channelRows(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.this_speaker(Studio left)",
      "settings.multi_channel.channels.front_right",
      "select",
      "settings.multi_channel.channels.lfe",
      "select",
    ]);
    await pickSpeaker(wrapper, "studio-right", 0);
    expect(createButton(wrapper).attributes("disabled")).toBeDefined();
    await pickSpeaker(wrapper, "attic", 1);
    // the subwoofer has no say in the name
    expect(wrapper.get("input").element.value).toBe("Studio");

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).toHaveBeenCalledWith(
      "sendspin",
      "Studio",
      {
        "studio-left": SpeakerChannel.FRONT_LEFT,
        "studio-right": SpeakerChannel.FRONT_RIGHT,
        attic: SpeakerChannel.LFE,
      },
    );
  });

  it("makes a speaker with a subwoofer, named after the speaker", async () => {
    const wrapper = mountDialog();
    await openDialog();

    await pickLayout(wrapper, ChannelLayout.LAYOUT_1_1);
    expect(channelRows(wrapper)).toEqual([
      "settings.multi_channel.main_speaker",
      "settings.multi_channel.this_speaker(Studio left)",
      "settings.multi_channel.channels.lfe",
      "select",
    ]);
    expect(wrapper.get("input").element.value).toBe("Studio left");
    expect(createButton(wrapper).attributes("disabled")).toBeDefined();
    await pickSpeaker(wrapper, "attic");

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).toHaveBeenCalledWith(
      "sendspin",
      "Studio left",
      {
        "studio-left": SpeakerChannel.FRONT_CENTER,
        attic: SpeakerChannel.LFE,
      },
    );
  });

  it("keeps the speakers on the channels the next layout has as well", async () => {
    const wrapper = mountDialog();
    await openDialog();
    await pickSpeaker(wrapper, "studio-right");

    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    expect(pickedSpeakers(wrapper)).toEqual(["studio-right", undefined]);

    // this speaker takes the first channel of a layout without its own
    await pickLayout(wrapper, ChannelLayout.LAYOUT_1_1);
    expect(channelRows(wrapper)).toEqual([
      "settings.multi_channel.main_speaker",
      "settings.multi_channel.this_speaker(Studio left)",
      "settings.multi_channel.channels.lfe",
      "select",
    ]);
    expect(pickedSpeakers(wrapper)).toEqual([undefined]);

    await pickSpeaker(wrapper, "attic");
    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    expect(channelRows(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "settings.multi_channel.this_speaker(Studio left)",
      "settings.multi_channel.channels.front_right",
      "select",
      "settings.multi_channel.channels.lfe",
      "select",
    ]);
    expect(pickedSpeakers(wrapper)).toEqual([undefined, "attic"]);
  });

  it("moves this speaker to the row it is picked on", async () => {
    const wrapper = mountDialog();
    await openDialog();
    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    await pickSpeaker(wrapper, "attic", 1);

    // the speaker on the subwoofer takes the channel this speaker leaves
    await pickSpeaker(wrapper, "studio-left", 1);

    expect(channelRows(wrapper)).toEqual([
      "settings.multi_channel.channels.front_left",
      "select",
      "settings.multi_channel.channels.front_right",
      "select",
      "settings.multi_channel.channels.lfe",
      "settings.multi_channel.this_speaker(Studio left)",
    ]);
    expect(pickedSpeakers(wrapper)).toEqual(["attic", undefined]);
  });

  it("moves a speaker that is picked on another row", async () => {
    const wrapper = mountDialog();
    await openDialog();
    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    await pickSpeaker(wrapper, "studio-right", 0);

    await pickSpeaker(wrapper, "studio-right", 1);

    expect(pickedSpeakers(wrapper)).toEqual([undefined, "studio-right"]);
  });

  it("offers only the layouts the server lists, and no choice for a single one", async () => {
    const wrapper = mountDialog();
    await openDialog({
      [ChannelLayout.LAYOUT_1_1]: [
        SpeakerChannel.FRONT_CENTER,
        SpeakerChannel.LFE,
      ],
    });

    expect(layoutSelect(wrapper).exists()).toBe(false);
    expect(channelRows(wrapper)).toEqual([
      "settings.multi_channel.main_speaker",
      "settings.multi_channel.this_speaker(Studio left)",
      "settings.multi_channel.channels.lfe",
      "select",
    ]);
  });

  it("shows no speakers of a layout up to 2.1, and a second channel on a 2.1 alone", async () => {
    const wrapper = mountDialog();
    await openDialog();

    expect(layoutSpeakers(wrapper)).toEqual([]);
    expect(twoChannelsNote(wrapper)).toBe(false);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_1_1);
    expect(twoChannelsNote(wrapper)).toBe(false);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    expect(twoChannelsNote(wrapper)).toBe(true);
  });

  it("names the speakers of every layout once there are wide ones", async () => {
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);

    expect(layoutChoice(wrapper).offered).toEqual(Object.keys(WIDE_LAYOUTS));
    expect(layoutSpeakers(wrapper)).toEqual([
      "Left, Right",
      "Left, Right, Subwoofer",
      "Speaker, Subwoofer",
      "Left, Right, Center",
      "Left, Right, Center, Subwoofer",
      "Left, Right, Surround left, Surround right",
      "Left, Right, Subwoofer, Surround left, Surround right",
      "Left, Right, Center, Surround left, Surround right",
      "Left, Right, Center, Subwoofer, Surround left, Surround right",
      "Left, Right, Center, Subwoofer, Surround left, Surround right, Rear left, Rear right",
    ]);
  });

  it("makes a 5.1 of three speakers that each play two channels", async () => {
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_5_1);
    expect(twoChannelsNote(wrapper)).toBe(true);

    // the first picker is the one on the right, as this speaker is on the left
    await pickSpeaker(wrapper, "studio-left", 0);
    // on two rows this speaker can leave either of them, so both have a picker
    expect(pickedSpeakers(wrapper).slice(0, 2)).toEqual([
      "studio-left",
      "studio-left",
    ]);
    await pickSpeaker(wrapper, "attic", 2);
    await pickSpeaker(wrapper, "attic", 3);
    await pickSpeaker(wrapper, "studio-right", 5);
    expect(createButton(wrapper).attributes("disabled")).toBeDefined();
    await pickSpeaker(wrapper, "studio-right", 4);
    await wrapper.get("input").setValue("Studio");
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).toHaveBeenCalledWith(
      "sendspin",
      "Studio",
      {
        "studio-left": [SpeakerChannel.FRONT_LEFT, SpeakerChannel.FRONT_RIGHT],
        attic: [SpeakerChannel.FRONT_CENTER, SpeakerChannel.LFE],
        "studio-right": [SpeakerChannel.SIDE_LEFT, SpeakerChannel.SIDE_RIGHT],
      },
    );
  });

  it("offers a speaker on no third row", async () => {
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_5_1);
    await pickSpeaker(wrapper, "attic", 1);
    expect(unavailableSpeakers(wrapper, 0)).toEqual([]);
    await pickSpeaker(wrapper, "attic", 2);

    expect(unavailableSpeakers(wrapper, 0)).toEqual(["attic"]);
    // it can still be picked on the rows it has
    expect(unavailableSpeakers(wrapper, 1)).toEqual([]);
  });

  it("corrects a full set of speakers that each play two channels", async () => {
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_5_1);
    // from the last row up, as this speaker has no picker while it is on one row
    await pickOffered(wrapper, "attic", 4);
    await pickOffered(wrapper, "studio-right", 3);
    await pickOffered(wrapper, "studio-right", 2);
    await pickOffered(wrapper, "attic", 1);
    await pickOffered(wrapper, "studio-left", 0);
    expect(pickedSpeakers(wrapper)).toEqual([
      "studio-left",
      "studio-left",
      "attic",
      "studio-right",
      "studio-right",
      "attic",
    ]);
    // every speaker is on two rows, so no picker offers another one
    expect(
      [0, 1, 2, 3, 4, 5].map((row) => unavailableSpeakers(wrapper, row).length),
    ).toEqual([2, 2, 2, 2, 2, 2]);

    await clearRow(wrapper, 5);
    expect(pickedSpeakers(wrapper)[5]).toBeUndefined();
    expect(createButton(wrapper).attributes("disabled")).toBeDefined();
    await pickOffered(wrapper, "attic", 3);
    await pickOffered(wrapper, "studio-right", 5);
    await wrapper.get("input").setValue("Studio");
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).toHaveBeenCalledWith(
      "sendspin",
      "Studio",
      {
        "studio-left": [SpeakerChannel.FRONT_LEFT, SpeakerChannel.FRONT_RIGHT],
        attic: [SpeakerChannel.FRONT_CENTER, SpeakerChannel.LFE],
        "studio-right": [SpeakerChannel.SIDE_LEFT, SpeakerChannel.SIDE_RIGHT],
      },
    );
  });

  it("clears a row with a speaker, but not the last one of this speaker", async () => {
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_3_0);
    // an empty row has nothing to clear
    expect(clearOption(wrapper, 0)).toBeUndefined();
    await pickOffered(wrapper, "studio-left", 0);

    await clearRow(wrapper, 0);

    expect(channelRows(wrapper).slice(0, 4)).toEqual([
      "settings.multi_channel.channels.front_left",
      "select",
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.this_speaker(Studio left)",
    ]);
    expect(pickedSpeakers(wrapper)).toEqual([undefined, undefined]);
  });

  it("clears no row while a speaker can not take two", async () => {
    const wrapper = mountDialog();
    await openDialog();
    await pickSpeaker(wrapper, "attic");
    expect(clearOption(wrapper, 0)).toBeUndefined();

    await pickLayout(wrapper, ChannelLayout.LAYOUT_1_1);
    await pickSpeaker(wrapper, "attic");
    expect(clearOption(wrapper, 0)).toBeUndefined();
  });

  it("names each picker after its row", async () => {
    const wrapper = mountDialog();
    await openDialog();
    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);

    expect(
      wrapper
        .findAll('[data-testid="multi-channel-speaker"]')
        .map((trigger) => trigger.attributes("aria-label")),
    ).toEqual([
      "settings.multi_channel.channels.front_right",
      "settings.multi_channel.channels.lfe",
    ]);
  });

  it("says a speaker can take more channels only where it can", async () => {
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    const one = "settings.multi_channel.make_description(Studio left)";
    const more = "settings.multi_channel.make_description_shared(Studio left)";
    expect(wrapper.text()).toContain(one);
    expect(wrapper.text()).not.toContain(more);

    await pickLayout(wrapper, ChannelLayout.LAYOUT_5_1);
    expect(wrapper.text()).toContain(more);
    expect(wrapper.text()).not.toContain(one);

    // a 2.1 lets one speaker play left and right, whatever other layouts there are
    await openDialog();
    expect(wrapper.text()).toContain(one);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    expect(wrapper.text()).toContain(more);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_1_1);
    expect(wrapper.text()).toContain(one);
  });

  it("puts a speaker on left and right of a 2.1, but not on the subwoofer as well", async () => {
    const wrapper = mountDialog();
    // also where no layout is wider than the 2.1
    await openDialog();
    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    await pickSpeaker(wrapper, "attic", 1);
    await pickSpeaker(wrapper, "studio-left", 0);
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).toHaveBeenCalledWith(
      "sendspin",
      "Studio left",
      {
        "studio-left": [SpeakerChannel.FRONT_LEFT, SpeakerChannel.FRONT_RIGHT],
        attic: SpeakerChannel.LFE,
      },
    );

    await openDialog(WIDE_LAYOUTS);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);
    await pickSpeaker(wrapper, "attic", 1);
    await pickSpeaker(wrapper, "attic", 0);
    expect(pickedSpeakers(wrapper)).toEqual(["attic", undefined]);
  });

  it("moves a speaker of a stereo pair, which takes two speakers", async () => {
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    expect(twoChannelsNote(wrapper)).toBe(false);
    await pickSpeaker(wrapper, "attic");

    await pickSpeaker(wrapper, "studio-left");

    expect(pickedSpeakers(wrapper)).toEqual(["attic"]);
  });

  it("takes a speaker off a second channel the next layout does not let it share", async () => {
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_3_1);
    await pickSpeaker(wrapper, "attic", 0);
    await pickSpeaker(wrapper, "attic", 2);

    await pickLayout(wrapper, ChannelLayout.LAYOUT_2_1);

    expect(pickedSpeakers(wrapper)).toEqual(["attic", undefined]);
  });

  it("puts a speaker on as many rows as it plays together", async () => {
    speakersPlay({ "studio-left": [1, 2], attic: [1, 2, 6] });
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_7_1);
    expect(shareNote(wrapper)).toBe(
      "settings.multi_channel.more_channels_note",
    );
    // this speaker moves to the rear pair; its only row has no picker, so 6 is both of them
    await pickOffered(wrapper, "studio-left", 6);
    await clearRow(wrapper, 0);
    await pickOffered(wrapper, "studio-left", 6);
    await wrapper.get("input").setValue("Studio");

    for (const row of [0, 1]) await pickOffered(wrapper, "attic", row);
    expect(misfits(wrapper)).toEqual([]);
    for (const [row, count] of [
      [2, 3],
      [3, 4],
      [4, 5],
    ]) {
      await pickOffered(wrapper, "attic", row);
      expect(misfits(wrapper)).toEqual([
        `settings.multi_channel.channel_count_misfit(Attic,${count},1, 2, or 6)`,
      ]);
      expect(createButton(wrapper).attributes("disabled")).toBeDefined();
    }
    await pickOffered(wrapper, "attic", 5);
    expect(misfits(wrapper)).toEqual([]);
    // six is all it plays
    expect(unavailableSpeakers(wrapper, 6)).toContain("attic");
    expect(createButton(wrapper).attributes("disabled")).toBeUndefined();

    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(createMultiChannelPlayer).toHaveBeenCalledWith(
      "sendspin",
      "Studio",
      {
        attic: WIDE_LAYOUTS[ChannelLayout.LAYOUT_5_1],
        "studio-left": [SpeakerChannel.BACK_LEFT, SpeakerChannel.BACK_RIGHT],
      },
    );
  });

  it("creates nothing while a speaker is on a count it can not play", async () => {
    speakersPlay({ "studio-left": [1, 2], attic: [1, 2, 4] });
    const wrapper = mountDialog();
    await openDialog(WIDE_LAYOUTS);
    await pickLayout(wrapper, ChannelLayout.LAYOUT_5_0);
    await wrapper.get("input").setValue("Studio");
    for (const row of [0, 1, 2]) await pickOffered(wrapper, "attic", row);
    await pickOffered(wrapper, "studio-left", 3);
    // every row has a speaker, so the count alone is what is left
    expect(pickedSpeakers(wrapper)).toEqual([
      "studio-left",
      "attic",
      "attic",
      "attic",
      "studio-left",
    ]);
    expect(misfits(wrapper)).toHaveLength(1);
    expect(createButton(wrapper).attributes("disabled")).toBeDefined();

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(createMultiChannelPlayer).not.toHaveBeenCalled();
  });

  function speakersPlay(counts: SpeakerChannelCounts) {
    apiMock.getMultiChannelCandidateChannelCounts.mockResolvedValue(counts);
  }

  function openDialog(layouts: MultiChannelLayouts = STEREO_LAYOUTS) {
    eventbus.emit("multiChannelPlayerDialog", {
      playerId: "studio-left",
      playerName: "Studio left",
      protocol: sendspinProtocol(),
      layouts,
      onCreated,
    });
    return flushPromises();
  }
});

/** Pick a speaker on a row with a picker, counting only the rows that have one. */
async function pickSpeaker(
  wrapper: ReturnType<typeof mountDialog>,
  playerId: string,
  picker = 0,
) {
  speakerPickers(wrapper)[picker].vm.$emit("update:modelValue", playerId);
  await flushPromises();
}

/** Pick a speaker on a row the way a user can: only one the picker offers. */
async function pickOffered(
  wrapper: ReturnType<typeof mountDialog>,
  playerId: string,
  picker: number,
) {
  const option = speakerPickers(wrapper)
    [picker].findAllComponents(SelectItemStub)
    .find((item) => item.props("value") === playerId);
  expect(option?.props("disabled")).toBe(false);
  await pickSpeaker(wrapper, playerId, picker);
}

/** The option of a picker that clears its row, undefined when it has none. */
function clearOption(wrapper: ReturnType<typeof mountDialog>, picker: number) {
  return speakerPickers(wrapper)
    [picker].findAllComponents(SelectItemStub)
    .find(
      (option) =>
        option.attributes("data-testid") === "multi-channel-clear-row",
    );
}

async function clearRow(
  wrapper: ReturnType<typeof mountDialog>,
  picker: number,
) {
  const option = clearOption(wrapper, picker);
  expect(option?.props("disabled")).toBeFalsy();
  await pickSpeaker(wrapper, option!.props("value") as string, picker);
}

/** The pickers of the channel rows, in the order of the rows. */
function speakerPickers(wrapper: ReturnType<typeof mountDialog>) {
  const rows = wrapper.get('[data-testid="multi-channel-channels"]').element;
  return wrapper
    .findAllComponents(SelectStub)
    .filter((select) => rows.contains(select.element));
}

function layoutSelect(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper
    .getComponent(MultiChannelLayoutChoice)
    .findComponent(SelectStub);
}

async function pickLayout(
  wrapper: ReturnType<typeof mountDialog>,
  layout: ChannelLayout,
) {
  layoutSelect(wrapper).vm.$emit("update:modelValue", layout);
  await flushPromises();
}

function layoutChoice(wrapper: ReturnType<typeof mountDialog>) {
  return {
    picked: layoutSelect(wrapper).props("modelValue"),
    offered: layoutSelect(wrapper)
      .findAllComponents(SelectItemStub)
      .map((option) => option.props("value")),
  };
}

/** The speakers the first picker offers. */
function offeredSpeakers(wrapper: ReturnType<typeof mountDialog>): string[] {
  return speakerPickers(wrapper)[0]
    .findAllComponents(SelectItemStub)
    .map((option) => option.props("value") as string);
}

/** The speaker each picker holds, in the order of the rows. */
function pickedSpeakers(wrapper: ReturnType<typeof mountDialog>) {
  return speakerPickers(wrapper).map((select) => select.props("modelValue"));
}

/** The line with its speakers under each layout. */
function layoutSpeakers(wrapper: ReturnType<typeof mountDialog>): string[] {
  return wrapper
    .findAll('[data-testid="multi-channel-layout-speakers"]')
    .map((line) => line.text());
}

/** The line that says a speaker can take more channels, undefined when there is none. */
function shareNote(
  wrapper: ReturnType<typeof mountDialog>,
): string | undefined {
  const note = wrapper.find('[data-testid="multi-channel-share-note"]');
  return note.exists() ? note.text() : undefined;
}

/** The lines on speakers that can not play as many channels as they are on. */
function misfits(wrapper: ReturnType<typeof mountDialog>): string[] {
  return wrapper
    .findAll('[data-testid="multi-channel-misfit"]')
    .map((line) => line.text());
}

function twoChannelsNote(wrapper: ReturnType<typeof mountDialog>): boolean {
  return shareNote(wrapper) === "settings.multi_channel.two_channels_note";
}

/** The speakers a picker shows but does not let the user pick. */
function unavailableSpeakers(
  wrapper: ReturnType<typeof mountDialog>,
  picker: number,
): string[] {
  return speakerPickers(wrapper)
    [picker].findAllComponents(SelectItemStub)
    .filter((option) => option.props("disabled"))
    .map((option) => option.props("value") as string);
}

/** The cells of the channel rows in order: a channel, then this speaker or the picker. */
function channelRows(wrapper: ReturnType<typeof mountDialog>): string[] {
  const grid = wrapper.get('[data-testid="multi-channel-channels"]').element;
  return [...grid.children]
    .filter((cell) => cell.tagName !== "BUTTON")
    .map((cell) =>
      cell.classList.contains("select")
        ? "select"
        : (cell.textContent ?? "").trim(),
    );
}

function createButton(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.get('[data-testid="multi-channel-create"]');
}

function sendspinProtocol(
  overrides: Partial<PlayerProtocolInfo> = {},
): PlayerProtocolInfo {
  return {
    protocol_id: "client",
    domain: "sendspin",
    provider: "sendspin",
    role: ProtocolRole.NATIVE,
    available: true,
    active: false,
    ...overrides,
  };
}

/** The answer of the server for speakers that play one or two channels. */
function stereoSpeakers(...playerIds: string[]): SpeakerChannelCounts {
  return Object.fromEntries(playerIds.map((id) => [id, [1, 2]]));
}

// the dialog names the speakers the server lists, so a name is all a player needs here
function speaker(playerId: string, name: string): Player {
  return { player_id: playerId, name } as Player;
}
