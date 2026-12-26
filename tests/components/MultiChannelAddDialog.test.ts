import MultiChannelAddDialog from "@/components/MultiChannelAddDialog.vue";
import type { SpeakerPosition } from "@/helpers/multi_channel";
import { type Player, SpeakerChannel } from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { addSpeakers, apiMock, storeMock } = vi.hoisted(() => ({
  addSpeakers: vi.fn(),
  apiMock: {
    getMultiChannelCandidateChannelCounts: vi.fn(),
    getProvider: vi.fn(),
    players: {} as Record<string, Player>,
  },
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
  addSpeakers,
  getOutputName: (protocol: { domain: string }) => `output ${protocol.domain}`,
}));

vi.mock("@/helpers/players", () => ({
  getPlayerDisplayName: (player: Player) => player.name,
}));

const passthroughStub = { template: "<div><slot /></div>" };
// the real dialog only mounts its content while it is open, so the stub does too
const DialogStub = {
  props: ["open"],
  emits: ["update:open"],
  template: `<div v-if="open" class="add-dialog"><slot /></div>`,
};
const ButtonStub = {
  props: ["disabled", "loading"],
  template: `<button :disabled="disabled || loading"><slot /></button>`,
};
const SelectStub = {
  name: "Select",
  props: ["modelValue", "disabled"],
  emits: ["update:modelValue"],
  template: `<div class="speaker-select" :data-disabled="disabled"><slot /></div>`,
};
const SelectItemStub = {
  name: "SelectItem",
  props: ["value"],
  template: `<div class="speaker-option"><slot /></div>`,
};

function mountDialog() {
  return mount(MultiChannelAddDialog, {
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
        Select: SelectStub,
        SelectContent: passthroughStub,
        SelectItem: SelectItemStub,
        SelectTrigger: passthroughStub,
        SelectValue: passthroughStub,
      },
    },
  });
}

describe("MultiChannelAddDialog", () => {
  // the dialog is mounted once for the whole app and unsubscribes on unmount, so a
  // leaked instance would answer the next test's event as well
  enableAutoUnmount(afterEach);

  const onAdded = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    storeMock.dialogActive = false;
    apiMock.players = Object.fromEntries(
      [speaker("sub", "Sub"), speaker("attic", "Attic")].map((player) => [
        player.player_id,
        player,
      ]),
    );
    apiMock.getMultiChannelCandidateChannelCounts.mockResolvedValue({
      sub: [1, 2],
      attic: [1, 2],
    });
    apiMock.getProvider.mockReturnValue({ domain: "sendspin" });
    addSpeakers.mockResolvedValue(true);
  });

  it("opens with the speakers the server lists, by name", async () => {
    const wrapper = mountDialog();
    await openDialog();

    expect(storeMock.dialogActive).toBe(true);
    expect(apiMock.getMultiChannelCandidateChannelCounts).toHaveBeenCalledWith(
      "sendspin--1",
    );
    expect(wrapper.text()).toContain(
      "settings.multi_channel.add_subwoofer_description(Studio)",
    );
    expect(wrapper.text()).toContain(
      "settings.multi_channel.add_subwoofer_note(output sendspin,Studio)",
    );
    expect(offeredSpeakers(wrapper)).toEqual(["attic", "sub"]);
    expect(addButton(wrapper).attributes("disabled")).toBeDefined();
  });

  it("adds the speaker picked and closes", async () => {
    const wrapper = mountDialog();
    await openDialog();

    await pickSpeaker(wrapper, "sub");
    expect(addButton(wrapper).attributes("disabled")).toBeUndefined();
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(addSpeakers).toHaveBeenCalledWith("studio", "Studio", "subwoofer", {
      [SpeakerChannel.LFE]: "sub",
    });
    expect(wrapper.find(".add-dialog").exists()).toBe(false);
    expect(storeMock.dialogActive).toBe(false);
    expect(onAdded).toHaveBeenCalledOnce();
  });

  it("stays open when the server refuses, to pick another speaker", async () => {
    addSpeakers.mockResolvedValueOnce(false);
    const wrapper = mountDialog();
    await openDialog();
    await pickSpeaker(wrapper, "sub");

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(wrapper.find(".add-dialog").exists()).toBe(true);
    expect(onAdded).not.toHaveBeenCalled();
    expect(addButton(wrapper).attributes("disabled")).toBeUndefined();
  });

  it("says so when no speaker can join", async () => {
    apiMock.getMultiChannelCandidateChannelCounts.mockResolvedValueOnce({});
    const wrapper = mountDialog();
    await openDialog();

    expect(offeredSpeakers(wrapper)).toEqual([]);
    expect(
      wrapper.find('[data-testid="multi-channel-no-speakers"]').exists(),
    ).toBe(true);
    expect(wrapper.get(".speaker-select").attributes("data-disabled")).toBe(
      "true",
    );
  });

  it("has no channel names and no second channel for a single speaker", async () => {
    const wrapper = mountDialog();
    await openDialog("center");

    expect(wrapper.findAllComponents(SelectStub)).toHaveLength(1);
    expect(wrapper.text()).toContain("settings.multi_channel.add_center_title");
    expect(wrapper.text()).toContain(
      "settings.multi_channel.add_speakers_note(output sendspin,Studio)",
    );
    expect(wrapper.text()).not.toContain(
      "settings.multi_channel.two_channels_note",
    );
  });

  it("adds a pair once both channels have a speaker", async () => {
    const wrapper = mountDialog();
    await openDialog("side");
    expect(wrapper.text()).toContain("Surround left");
    expect(wrapper.text()).toContain("Surround right");

    await pickSpeaker(wrapper, "sub", 1);
    expect(addButton(wrapper).attributes("disabled")).toBeDefined();
    await pickSpeaker(wrapper, "attic", 0);
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(addSpeakers).toHaveBeenCalledWith("studio", "Studio", "side", {
      [SpeakerChannel.SIDE_LEFT]: "attic",
      [SpeakerChannel.SIDE_RIGHT]: "sub",
    });
  });

  it("takes one speaker for both channels of a pair", async () => {
    const wrapper = mountDialog();
    await openDialog("back");

    await pickSpeaker(wrapper, "attic", 0);
    await pickSpeaker(wrapper, "attic", 1);
    expect(addButton(wrapper).attributes("disabled")).toBeUndefined();
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(addSpeakers).toHaveBeenCalledWith("studio", "Studio", "back", {
      [SpeakerChannel.BACK_LEFT]: "attic",
      [SpeakerChannel.BACK_RIGHT]: "attic",
    });
  });

  it("moves a speaker that plays one channel, which takes no second one", async () => {
    apiMock.getMultiChannelCandidateChannelCounts.mockResolvedValue({
      sub: [1, 2],
      attic: [1],
    });
    const wrapper = mountDialog();
    await openDialog("side");

    await pickSpeaker(wrapper, "attic", 0);
    await pickSpeaker(wrapper, "attic", 1);
    expect(pickedSpeakers(wrapper)).toEqual([undefined, "attic"]);
    expect(addButton(wrapper).attributes("disabled")).toBeDefined();

    // picked where another speaker is, the two swap
    await pickSpeaker(wrapper, "sub", 0);
    await pickSpeaker(wrapper, "attic", 0);
    expect(pickedSpeakers(wrapper)).toEqual(["attic", "sub"]);
    expect(addButton(wrapper).attributes("disabled")).toBeUndefined();
  });

  function openDialog(position: SpeakerPosition = "subwoofer") {
    eventbus.emit("multiChannelAddDialog", {
      position,
      playerId: "studio",
      playerName: "Studio",
      provider: "sendspin--1",
      onAdded,
    });
    return flushPromises();
  }
});

async function pickSpeaker(
  wrapper: ReturnType<typeof mountDialog>,
  playerId: string,
  picker = 0,
) {
  wrapper
    .findAllComponents(SelectStub)
    [picker].vm.$emit("update:modelValue", playerId);
  await flushPromises();
}

/** The speaker each picker holds, in the order of the rows. */
function pickedSpeakers(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper
    .findAllComponents(SelectStub)
    .map((select) => select.props("modelValue"));
}

function offeredSpeakers(wrapper: ReturnType<typeof mountDialog>): string[] {
  return wrapper
    .findAllComponents(SelectItemStub)
    .map((option) => option.props("value") as string);
}

function addButton(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.get('[data-testid="multi-channel-add"]');
}

// the dialog names the speakers the server lists, so a name is all a player needs here
function speaker(playerId: string, name: string): Player {
  return { player_id: playerId, name } as Player;
}
