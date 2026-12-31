import { useCanMeasure } from "@/composables/room-correction/useCanMeasure";
import { useNativeCapture } from "@/composables/room-correction/useNativeCapture";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { withSetup } from "./withSetup";

const { companion, toastError } = vi.hoisted(() => ({
  toastError: vi.fn(),
  companion: {
    listCompanionAudioInputs: vi.fn(),
    startCompanionCapture: vi.fn(),
    stopCompanionCapture: vi.fn(),
  },
}));

vi.mock("@/plugins/companion", () => companion);
vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

const INPUT = { id: "mic-1", name: "USB mic", isDefault: true, channels: 1 };

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  sessionId.value = "session-1";
  companion.listCompanionAudioInputs.mockResolvedValue([INPUT]);
  companion.startCompanionCapture.mockResolvedValue(undefined);
  companion.stopCompanionCapture.mockResolvedValue(undefined);
});

// the id of the wizard's session, empty once the wizard has none
const sessionId = ref("session-1");

async function mountCapture() {
  const mounted = withSetup(() => useNativeCapture(() => sessionId.value));
  await flushPromises();
  return mounted;
}

describe("useNativeCapture", () => {
  it("records the session through the picked input", async () => {
    const { result, wrapper } = await mountCapture();

    await result.start("mic-1", 1);

    expect(companion.startCompanionCapture).toHaveBeenCalledWith(
      "session-1",
      "mic-1",
      1,
    );
    expect(result.error.value).toBeNull();
    wrapper.unmount();
  });

  it("shows the reason the desktop app gives when it cannot record", async () => {
    const { result, wrapper } = await mountCapture();
    companion.startCompanionCapture.mockRejectedValue(
      "The server refused the recording: sample rate 96000 not supported",
    );

    await result.start("mic-1", 0);

    expect(result.error.value).toBe(
      "Could not record with this input. The server refused the recording: sample rate 96000 not supported",
    );
    expect(result.starting.value).toBe(false);
    wrapper.unmount();
  });

  it.each([
    [
      "sample_rate_too_high",
      "Could not record with this input. Set this input to 48 kHz in your system's sound settings.",
    ],
    [
      "microphone_permission_denied",
      "Could not record with this input. Allow Music Assistant to use the microphone in System Settings, under Privacy & Security, Microphone.",
    ],
  ])("explains the desktop app's refusal %s", async (code, text) => {
    const { result, wrapper } = await mountCapture();
    companion.startCompanionCapture.mockRejectedValue(code);

    await result.start("mic-1", 0);

    expect(result.error.value).toBe(text);
    wrapper.unmount();
  });

  it("stops the recording when its own session is left", async () => {
    const { result, wrapper } = await mountCapture();
    await result.start("mic-1", 0);

    wrapper.unmount();
    await flushPromises();

    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
  });

  it("knows and stops its recording also after a reload", async () => {
    // a reload unmounts nothing
    const before = await mountCapture();
    expect(before.result.recordsSession.value).toBe(false);
    await before.result.start("mic-1", 0);
    expect(before.result.recordsSession.value).toBe(true);

    const { result, wrapper } = await mountCapture();
    expect(result.recordsSession.value).toBe(true);
    wrapper.unmount();
    await flushPromises();

    expect(companion.stopCompanionCapture.mock.calls).toEqual([["session-1"]]);
    const again = await mountCapture();
    expect(again.result.recordsSession.value).toBe(false);
  });

  it.each(["session-2", ""])(
    "leaves a recording from before a reload alone while another session is open (now: '%s')",
    async (now) => {
      const before = await mountCapture();
      await before.result.start("mic-1", 0);

      sessionId.value = now;
      const { result, wrapper } = await mountCapture();
      expect(result.recordsSession.value).toBe(false);
      result.stop();
      wrapper.unmount();
      await flushPromises();

      expect(companion.stopCompanionCapture).not.toHaveBeenCalled();
    },
  );

  it("no longer counts a recording the app refused as its own", async () => {
    const { result, wrapper } = await mountCapture();
    companion.startCompanionCapture.mockRejectedValue("busy");

    await result.start("mic-1", 0);

    expect(result.recordsSession.value).toBe(false);
    wrapper.unmount();
  });

  it("stops the recording when the wizard is left before the inputs are listed", async () => {
    const before = await mountCapture();
    await before.result.start("mic-1", 0);
    let list!: (inputs: (typeof INPUT)[]) => void;
    companion.listCompanionAudioInputs.mockReturnValue(
      new Promise((resolve) => (list = resolve)),
    );
    const { wrapper } = withSetup(() => useNativeCapture(() => "session-1"));

    wrapper.unmount();
    list([INPUT]);
    await flushPromises();

    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
  });

  it("stops a recording the app accepted after the wizard closed", async () => {
    let accept!: () => void;
    companion.startCompanionCapture.mockReturnValue(
      new Promise<void>((resolve) => (accept = resolve)),
    );
    const { result, wrapper } = await mountCapture();

    const starting = result.start("mic-1", 0);
    wrapper.unmount();
    await flushPromises();
    companion.stopCompanionCapture.mockClear();
    accept();
    await starting;
    await flushPromises();

    expect(companion.stopCompanionCapture).toHaveBeenCalledOnce();
  });

  it.each(["stop", "leave"])(
    "stops its recording on %s after the session is gone",
    async (end) => {
      const { result, wrapper } = await mountCapture();
      await result.start("mic-1", 0);

      sessionId.value = "";
      if (end === "stop") result.stop();
      else wrapper.unmount();
      await flushPromises();

      expect(companion.stopCompanionCapture.mock.calls).toEqual([
        ["session-1"],
      ]);
      wrapper.unmount();
    },
  );

  it.each(["", "session-2"])(
    "stops a recording that starts after the user gave up its session (now: '%s')",
    async (now) => {
      let accept!: () => void;
      companion.startCompanionCapture.mockReturnValue(
        new Promise<void>((resolve) => (accept = resolve)),
      );
      const { result, wrapper } = await mountCapture();
      const starting = result.start("mic-1", 0);
      result.stop();
      sessionId.value = now;
      await flushPromises();
      companion.stopCompanionCapture.mockClear();

      accept();
      await starting;
      await flushPromises();

      expect(companion.stopCompanionCapture.mock.calls).toEqual([
        ["session-1"],
      ]);
      wrapper.unmount();
    },
  );

  it("shows no error for a recording stopped while it started", async () => {
    let refuse!: (reason: string) => void;
    companion.startCompanionCapture.mockReturnValue(
      new Promise<void>((_, reject) => (refuse = reject)),
    );
    const { result, wrapper } = await mountCapture();
    const starting = result.start("mic-1", 0);

    result.stop();
    refuse("Capture stopped");
    await starting;

    expect(result.error.value).toBeNull();
    expect(result.starting.value).toBe(false);
    wrapper.unmount();
  });

  it("keeps the last inputs when a later look at them fails, and still stops", async () => {
    const { result, wrapper } = await mountCapture();
    await result.start("mic-1", 0);
    companion.listCompanionAudioInputs.mockRejectedValue("no answer");

    await result.refresh();

    expect(result.inputs.value).toEqual([INPUT]);
    expect(toastError).toHaveBeenCalledWith(
      "The microphones of this computer could not be listed.",
    );
    result.stop();
    await flushPromises();
    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
    wrapper.unmount();
  });

  it("stops without waiting for a look at the inputs that is under way", async () => {
    const { result, wrapper } = await mountCapture();
    await result.start("mic-1", 0);
    companion.listCompanionAudioInputs.mockReturnValue(new Promise(() => {}));
    void result.refresh();

    result.stop();
    await flushPromises();

    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
    wrapper.unmount();
  });

  it("offers to look again when the first look at the inputs fails", async () => {
    companion.listCompanionAudioInputs.mockRejectedValue("no answer");
    const { result, wrapper } = await mountCapture();

    expect(result.inputs.value).toEqual([]);
    expect(result.cannotRecord.value).toBe(false);
    wrapper.unmount();
  });

  it("sends no stop from a client that cannot record", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    const { result, wrapper } = await mountCapture();

    result.stop("session-1");
    wrapper.unmount();
    await flushPromises();

    expect(companion.stopCompanionCapture).not.toHaveBeenCalled();
  });

  it("tells the user when the microphone could not be stopped, and can try again", async () => {
    const { result, wrapper } = await mountCapture();
    await result.start("mic-1", 0);
    companion.stopCompanionCapture.mockRejectedValue(new Error("gone"));

    result.stop();
    await flushPromises();

    expect(toastError).toHaveBeenCalledWith(
      "The microphone could not be stopped.",
    );
    expect(result.recordsSession.value).toBe(true);
    wrapper.unmount();
  });
});

describe("useCanMeasure", () => {
  it.each([
    ["lists its inputs", () => Promise.resolve([INPUT]), true],
    ["cannot record", () => Promise.resolve(null), false],
    ["fails to list them", () => Promise.reject("no answer"), true],
  ])("tells whether a client that %s measures", async (_, list, expected) => {
    companion.listCompanionAudioInputs.mockImplementation(list);

    const canMeasure = useCanMeasure();
    await flushPromises();

    expect(canMeasure.value).toBe(expected);
  });
});
