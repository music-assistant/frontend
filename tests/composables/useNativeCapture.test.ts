import { useNativeCapture } from "@/composables/room-correction/useNativeCapture";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
  companion.listCompanionAudioInputs.mockResolvedValue([INPUT]);
  companion.startCompanionCapture.mockResolvedValue(undefined);
  companion.stopCompanionCapture.mockResolvedValue(undefined);
});

async function mountCapture() {
  const mounted = withSetup(() => useNativeCapture(() => "session-1"));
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
    const { wrapper } = await mountCapture();

    wrapper.unmount();
    await flushPromises();

    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
  });

  it("stops the recording when the wizard is left before the inputs are listed", async () => {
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

  it("sends no stop from a client that cannot record", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    const { result, wrapper } = await mountCapture();

    result.stop();
    wrapper.unmount();
    await flushPromises();

    expect(companion.stopCompanionCapture).not.toHaveBeenCalled();
  });

  it("tells the user when the microphone could not be stopped", async () => {
    const { result, wrapper } = await mountCapture();
    companion.stopCompanionCapture.mockRejectedValue(new Error("gone"));

    result.stop();
    await flushPromises();

    expect(toastError).toHaveBeenCalledWith(
      "The microphone could not be stopped.",
    );
    wrapper.unmount();
  });
});
