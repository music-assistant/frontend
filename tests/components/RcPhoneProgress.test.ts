import RcPhoneProgress from "@/components/room-correction/RcPhoneProgress.vue";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { api, ConnectionState } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { eventbus } from "@/plugins/eventbus";
import { i18n } from "@/plugins/i18n";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const { client, events } = vi.hoisted(() => {
  const events: ((session: RoomCorrectionSession) => void)[] = [];
  return {
    events,
    client: {
      get: vi.fn(),
      subscribe: vi.fn(
        (_: string, callback: (session: RoomCorrectionSession) => void) => {
          events.push(callback);
          return () => {};
        },
      ),
      cancel: vi.fn(),
    },
  };
});

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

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
  events.length = 0;
});

function mountCard(canOpen = false) {
  return mount(RcPhoneProgress, {
    props: { sessionId: "session-1", canOpen },
    global: { plugins: [i18n] },
  });
}

describe("RcPhoneProgress", () => {
  it("follows the phone's measurement spot by spot", async () => {
    client.get.mockResolvedValue(MEASURING);
    const wrapper = mountCard();
    await flushPromises();

    expect(wrapper.text()).toContain("Measuring on your phone");
    expect(wrapper.text()).toContain("Spot 2");
    expect(wrapper.text()).toContain("Recording");
    expect(wrapper.text()).toContain("About 12 s left");

    events[0]({ ...MEASURING, state: "computing", progress: null });
    await flushPromises();

    expect(wrapper.text()).toContain("Working out the correction");
    wrapper.unmount();
  });

  it("names no device before a microphone connects", async () => {
    client.get.mockResolvedValue({
      ...MEASURING,
      state: "waiting_for_mic",
      capture: null,
    });
    const wrapper = mountCard();
    await flushPromises();

    expect(wrapper.text()).toContain("Measuring on another device");
    wrapper.unmount();
  });

  it("opens the measurement where this client can take part", async () => {
    client.get.mockResolvedValue(MEASURING);
    const wrapper = mountCard(true);
    await flushPromises();

    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Open")!
      .trigger("click");

    expect(wrapper.emitted("open")).toEqual([["session-1"]]);
    wrapper.unmount();
  });

  it("says that it waits once the phone's microphone went away", async () => {
    client.get.mockResolvedValue({
      ...MEASURING,
      state: "waiting_for_mic",
      phone_checked: true,
      capture: { ...MEASURING.capture, connected: false },
      progress: null,
    });
    const wrapper = mountCard();
    await flushPromises();

    expect(wrapper.text()).toContain("Measuring on your phone");
    expect(wrapper.text()).toContain("Waiting for the microphone");
    expect(wrapper.text()).not.toContain("Spot 2");
    wrapper.unmount();
  });

  it("keeps an event that arrived before the first answer", async () => {
    client.get.mockImplementation(async () => {
      events[0]({ ...MEASURING, state: "computing", progress: null });
      return MEASURING;
    });
    const wrapper = mountCard();
    await flushPromises();

    expect(wrapper.text()).toContain("Working out the correction");
    wrapper.unmount();
  });

  it("reads the session again after a reconnect", async () => {
    const before = api.state.value;
    onTestFinished(() => {
      api.state.value = before;
    });
    api.state.value = ConnectionState.INITIALIZED;
    client.get.mockResolvedValue(MEASURING);
    const wrapper = mountCard();
    await flushPromises();
    client.get.mockResolvedValue({ ...MEASURING, next_spot: 3 });

    api.state.value = ConnectionState.RECONNECTING;
    await flushPromises();
    api.state.value = ConnectionState.INITIALIZED;
    await flushPromises();

    expect(wrapper.text()).toContain("Spot 4");
    wrapper.unmount();
  });

  it("says nothing when the result came before the confirmed stop", async () => {
    const confirmations = vi.fn();
    eventbus.on("deleteConfirmationDialog", confirmations);
    onTestFinished(() =>
      eventbus.off("deleteConfirmationDialog", confirmations),
    );
    client.get.mockResolvedValue(MEASURING);
    const wrapper = mountCard();
    await flushPromises();
    client.cancel.mockRejectedValue(
      new ApiCommandError("Not now", 0, undefined, { code: "invalid_state" }),
    );

    await wrapper.find("button").trigger("click");
    await confirmations.mock.calls[0][0].onConfirm();
    expect(toastError).toHaveBeenCalledOnce();

    toastError.mockClear();
    events[0]({ ...MEASURING, state: "result" });
    await confirmations.mock.calls[0][0].onConfirm();
    expect(toastError).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("says nothing when the session ended while the connection was down", async () => {
    const before = api.state.value;
    onTestFinished(() => {
      api.state.value = before;
    });
    api.state.value = ConnectionState.INITIALIZED;
    client.get.mockResolvedValue(MEASURING);
    const wrapper = mountCard();
    await flushPromises();
    client.get.mockRejectedValue(
      new ApiCommandError("Unknown session", 0, undefined, {
        code: "unknown_session",
      }),
    );

    api.state.value = ConnectionState.RECONNECTING;
    await flushPromises();
    api.state.value = ConnectionState.INITIALIZED;
    await flushPromises();

    expect(toastError).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});
