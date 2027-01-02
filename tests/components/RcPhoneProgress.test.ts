import RcPhoneProgress from "@/components/room-correction/RcPhoneProgress.vue";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { ApiCommandError } from "@/plugins/api/errors";
import { eventbus } from "@/plugins/eventbus";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const { client, toast } = vi.hoisted(() => ({
  client: { cancel: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
vi.mock("vue-sonner", () => ({ toast }));

const MEASURING = roomCorrectionSession({
  state: "measuring",
  capture: {
    connected: true,
    platform: "android",
    model: "Galaxy S23",
    level_dbfs: null,
  },
  progress: {
    stage: "measuring",
    fraction: 0.5,
    seconds_left: 12,
    step_seconds_left: 4,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
});

function mountCard(session: RoomCorrectionSession = MEASURING) {
  return mount(RcPhoneProgress, {
    props: { session },
    global: { plugins: [i18n] },
  });
}

// opens the question of Stop measuring, resolving to its confirmation
async function askToStop(): Promise<() => Promise<void>> {
  const confirmations = vi.fn();
  eventbus.on("deleteConfirmationDialog", confirmations);
  onTestFinished(() => eventbus.off("deleteConfirmationDialog", confirmations));
  await mountCard()
    .findAll("button")
    .find((button) => button.text() === "Stop measuring")!
    .trigger("click");
  return confirmations.mock.calls[0][0].onConfirm;
}

describe("RcPhoneProgress", () => {
  it("follows the phone's measurement spot by spot", async () => {
    const wrapper = mountCard();

    expect(wrapper.text()).toContain("Measuring on your phone");
    expect(wrapper.text()).toContain("Spot 2");
    expect(wrapper.text()).toContain("Recording");
    expect(wrapper.text()).toContain("About 12 s left");

    await wrapper.setProps({
      session: { ...MEASURING, state: "computing", progress: null },
    });

    expect(wrapper.text()).toContain("Working out the correction");
    wrapper.unmount();
  });

  it("names no device before a microphone connects", () => {
    const wrapper = mountCard({
      ...MEASURING,
      state: "waiting_for_mic",
      capture: null,
    });

    expect(wrapper.text()).toContain("Measuring on another device");
    wrapper.unmount();
  });

  it("opens the measurement to control it from here", async () => {
    const wrapper = mountCard();

    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Open")!
      .trigger("click");

    expect(wrapper.emitted("open")).toEqual([["session-1"]]);
    wrapper.unmount();
  });

  it("says that it waits once the phone's microphone went away", () => {
    const wrapper = mountCard({
      ...MEASURING,
      state: "waiting_for_mic",
      phone_checked: true,
      capture: { ...MEASURING.capture!, connected: false },
      progress: null,
    });

    expect(wrapper.text()).toContain("Measuring on your phone");
    expect(wrapper.text()).toContain("Waiting for the microphone");
    expect(wrapper.text()).not.toContain("Spot 2");
    wrapper.unmount();
  });

  it("stops the measurement once confirmed and says so", async () => {
    const confirm = await askToStop();
    expect(client.cancel).not.toHaveBeenCalled();

    client.cancel.mockResolvedValue(undefined);
    await confirm();

    expect(client.cancel.mock.calls).toEqual([["session-1"]]);
    expect(toast.success).toHaveBeenCalledWith("Measurement stopped");
  });

  it("tells why the measurement could not be stopped", async () => {
    const confirm = await askToStop();

    client.cancel.mockRejectedValue(new ApiCommandError("Disk is full", 99));
    await confirm();

    expect(toast.error).toHaveBeenCalledWith("Disk is full");
  });

  it.each(["invalid_state", "unknown_session"])(
    "says nothing when the measurement ended before the confirmed stop (%s)",
    async (code) => {
      const confirm = await askToStop();

      client.cancel.mockRejectedValue(
        new ApiCommandError("Not now", 0, undefined, { code }),
      );
      await confirm();

      expect(toast.error).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    },
  );
});
