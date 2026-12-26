import RcProfileList from "@/components/room-correction/RcProfileList.vue";
import RcAppHandover from "@/components/room-correction/RcAppHandover.vue";
import RcPhoneProgress from "@/components/room-correction/RcPhoneProgress.vue";
import RoomCorrectionProfiles from "@/components/room-correction/RoomCorrectionProfiles.vue";
import type {
  RoomCorrectionProfile,
  RoomCorrectionSession,
  RoomCorrectionSetting,
} from "@/composables/room-correction/types";
import { confirmDiscard } from "@/composables/room-correction/useRunningSession";
import { api } from "@/plugins/api";
import { PlayerType } from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { i18n } from "@/plugins/i18n";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { player } from "../fixtures/player";

const profiles = ref<Partial<RoomCorrectionProfile>[]>([]);
const setting = ref<RoomCorrectionSetting | null>(null);
const rename = vi.fn();
vi.mock("@/composables/room-correction/useRoomCorrectionProfiles", () => ({
  useRoomCorrectionProfiles: () => ({
    profiles,
    setting,
    loaded: ref(true),
    failed: ref(false),
    activeProfile: ref(undefined),
    rename,
  }),
}));
const running = ref<Partial<RoomCorrectionSession> | null>(null);
const canMeasure = ref(true);
vi.mock("@/composables/room-correction/useRunningSession", () => ({
  useRunningSession: () => running,
  confirmDiscard: vi.fn(),
}));
vi.mock("@/composables/room-correction/useCanMeasure", () => ({
  useCanMeasure: () => canMeasure,
}));
vi.mock("@/composables/useDSPApplying", () => ({
  useDSPApplying: () => ({ applying: ref(false) }),
}));

const passthroughStub = { template: "<div><slot /></div>" };
// the real dialog only mounts its content while it is open, so the stub does too
const DialogStub = defineComponent({
  props: { open: Boolean },
  emits: ["update:open"],
  template: `<div v-if="open"><slot /></div>`,
});

function mountPage() {
  return mount(RoomCorrectionProfiles, {
    props: { playerId: "player-1", playerName: "Living room" },
    global: {
      plugins: [i18n],
      stubs: {
        RcAppHandover: true,
        RcProfileList: true,
        Dialog: DialogStub,
        DialogContent: passthroughStub,
        DialogFooter: passthroughStub,
        DialogHeader: passthroughStub,
        DialogTitle: passthroughStub,
        RcPhoneProgress: true,
      },
    },
  });
}

async function openRename() {
  profiles.value = [{ profile_id: "profile-1", name: "Sofa" }];
  const wrapper = mountPage();
  wrapper
    .getComponent({ name: "RcProfileList" })
    .vm.$emit("rename", profiles.value[0]);
  await nextTick();
  await wrapper.get("input").setValue("  Desk ");
  const dialog = wrapper.getComponent(DialogStub);
  return {
    wrapper,
    isOpen: () => dialog.props("open"),
    close: async () => {
      dialog.vm.$emit("update:open", false);
      await nextTick();
    },
  };
}

const measureTitle = () =>
  mountPage().findAll('[data-slot="card-title"]').at(-1)?.text();

beforeEach(() => {
  vi.clearAllMocks();
  running.value = null;
  setting.value = null;
  canMeasure.value = true;
});

afterEach(() => {
  delete api.players["player-1"];
});

describe("RoomCorrectionProfiles", () => {
  it("asks to measure the room while nothing is saved", () => {
    profiles.value = [];

    expect(measureTitle()).toBe("Measure your room");
  });

  it("keeps the rename dialog open until the name is saved, and saves it once", async () => {
    let land!: (renamed: boolean) => void;
    rename
      .mockReset()
      .mockReturnValue(new Promise((resolve) => (land = resolve)));
    const { wrapper, isOpen, close } = await openRename();

    await wrapper.get("form").trigger("submit");
    await wrapper.get("form").trigger("submit");
    await close();

    expect(isOpen()).toBe(true);
    expect(wrapper.get('button[type="submit"]').attributes("aria-busy")).toBe(
      "true",
    );

    land(true);
    await flushPromises();

    expect(isOpen()).toBe(false);
    expect(rename.mock.calls).toEqual([["profile-1", "Desk"]]);
  });

  it("keeps the typed name after a failed rename, to try again or cancel", async () => {
    rename.mockReset().mockResolvedValue(false);
    const { wrapper, isOpen, close } = await openRename();

    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(isOpen()).toBe(true);
    expect(wrapper.get("input").element.value).toBe("  Desk ");

    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(rename).toHaveBeenCalledTimes(2);

    await close();
    expect(isOpen()).toBe(false);
  });

  it("asks to measure again once a correction is saved", () => {
    profiles.value = [{ profile_id: "profile-1", name: "Sofa" }];

    expect(measureTitle()).toBe("Measure again");
  });

  it("says that kept recordings go with the last correction of their measurement", () => {
    const confirmations = vi.fn();
    eventbus.on("deleteConfirmationDialog", confirmations);
    const correction = (profile_id: string) => ({
      profile_id,
      name: profile_id,
      session_id: "session-1",
      recordings_kept: true,
    });
    profiles.value = [correction("sofa"), correction("desk")];
    const list = mountPage().findComponent(RcProfileList);

    list.vm.$emit("delete", profiles.value[0]);
    expect(confirmations.mock.lastCall![0].message).toBe(
      "This can't be undone.",
    );

    profiles.value = [correction("sofa")];
    list.vm.$emit("delete", profiles.value[0]);
    expect(confirmations.mock.lastCall![0].message).toContain(
      "recordings of its measurement are deleted too",
    );
    eventbus.off("deleteConfirmationDialog", confirmations);
  });

  it("says why nothing plays or is measured on a player whose output plays no correction", () => {
    profiles.value = [{ profile_id: "profile-1", name: "Sofa" }];
    setting.value = {
      player_id: "player-1",
      enabled: true,
      profile_id: "profile-1",
      unavailable_reason: "multi_channel_output",
    };
    const wrapper = mountPage();

    expect(
      wrapper.get('[data-testid="room-correction-unavailable"]').text(),
    ).toBe(
      "Room correction does not play while this speaker's output is 5.1 or 7.1. Set its output channels to stereo to use it.",
    );
    expect(wrapper.text()).not.toContain("Measure again");
    expect(wrapper.findComponent(RcAppHandover).exists()).toBe(false);
    expect(
      wrapper.findComponent({ name: "RcProfileList" }).props("unavailable"),
    ).toBe(true);
  });

  it("gives a set of speakers no advice about an output it can not change", () => {
    api.players["player-1"] = player({
      player_id: "player-1",
      type: PlayerType.MULTI_CHANNEL,
    });
    setting.value = {
      player_id: "player-1",
      enabled: false,
      profile_id: null,
      unavailable_reason: "multi_channel_output",
    };

    expect(
      mountPage().get('[data-testid="room-correction-unavailable"]').text(),
    ).toBe(
      "Room correction does not play on a player with a center, surround or rear speaker.",
    );
  });

  it("offers measuring only where this client records itself", () => {
    profiles.value = [];
    const measureButton = (wrapper: ReturnType<typeof mountPage>) =>
      wrapper.findAll("button").find((b) => b.text() === "Measure your room");

    expect(measureButton(mountPage())).toBeDefined();

    canMeasure.value = false;
    const wrapper = mountPage();
    expect(measureButton(wrapper)).toBeUndefined();
    expect(wrapper.findComponent(RcAppHandover).exists()).toBe(true);
  });

  it.each([
    { measuresHere: true, profileId: null, text: "is not saved yet" },
    {
      measuresHere: false,
      profileId: "profile-1",
      text: "A saved correction was being adjusted. Continue, or discard the adjustment.",
    },
  ])(
    "offers to continue or discard what is not saved (adjusting: $profileId, can measure here: $measuresHere)",
    async ({ measuresHere, profileId, text }) => {
      canMeasure.value = measuresHere;
      running.value = {
        session_id: "session-1",
        state: "result",
        profile_id: profileId,
        started_at: 0,
      };
      const wrapper = mountPage();

      expect(wrapper.text()).toContain(text);
      expect(wrapper.findComponent(RcPhoneProgress).exists()).toBe(false);
      const resume = wrapper
        .findAll("button")
        .find((button) => button.text() === "Continue")!;
      await resume.trigger("click");

      expect(wrapper.emitted("continue")).toEqual([["session-1", profileId]]);
    },
  );

  it("opens no result to compare while the player cannot play a correction", async () => {
    running.value = {
      session_id: "session-1",
      state: "result",
      profile_id: null,
      started_at: 0,
    };
    setting.value = {
      player_id: "player-1",
      enabled: false,
      profile_id: null,
      unavailable_reason: "multi_channel_output",
    };
    const wrapper = mountPage();
    const resume = () =>
      wrapper.findAll("button").find((button) => button.text() === "Continue")!;

    expect(resume().attributes("disabled")).toBeDefined();
    setting.value = { ...setting.value, unavailable_reason: null };
    await nextTick();
    await resume().trigger("click");

    expect(wrapper.emitted("continue")).toEqual([["session-1", null]]);
  });

  it("names the saved correction that is still being adjusted", () => {
    profiles.value = [
      { profile_id: "profile-1", name: "Sofa" },
      { profile_id: "profile-2", name: "Desk" },
    ];
    running.value = {
      session_id: "session-1",
      state: "result",
      profile_id: "profile-2",
      started_at: 0,
    };

    expect(mountPage().text()).toContain(
      '"Desk" was being adjusted. Continue, or discard the adjustment.',
    );
  });

  it("asks before adjusting another correction drops the changes left open", () => {
    profiles.value = [{ profile_id: "profile-1", name: "Sofa" }];
    running.value = {
      session_id: "session-1",
      state: "result",
      profile_id: "profile-2",
      started_at: 0,
    };
    const wrapper = mountPage();

    wrapper
      .findComponent({ name: "RcProfileList" })
      .vm.$emit("adjust", profiles.value[0]);

    expect(confirmDiscard).toHaveBeenCalledOnce();
    expect(wrapper.emitted("adjust")).toBeUndefined();
  });

  it.each([true, false])(
    "shows a measurement that runs on another device (can measure here: %s)",
    (measuresHere) => {
      canMeasure.value = measuresHere;
      running.value = {
        session_id: "session-1",
        state: "measuring",
        profile_id: null,
      };
      const wrapper = mountPage();
      const card = wrapper.getComponent(RcPhoneProgress);

      expect(card.props("canOpen")).toBe(measuresHere);
      expect(card.props("session")).toEqual(running.value);
      card.vm.$emit("open", "session-1");

      expect(wrapper.emitted("join")).toEqual([["session-1"]]);
    },
  );
});
