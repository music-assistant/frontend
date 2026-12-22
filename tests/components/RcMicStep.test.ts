import RcMicStep from "@/components/room-correction/RcMicStep.vue";
import { i18n } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const { deviceType } = store;
afterEach(() => {
  store.deviceType = deviceType;
});

function mountStep(
  canFinish: boolean,
  {
    canSetVolume = true,
    ...overrides
  }: Partial<InstanceType<typeof RcMicStep>["$props"]> & {
    canSetVolume?: boolean;
  } = {},
) {
  const wrapper = mount(RcMicStep, {
    props: {
      session: roomCorrectionSession({
        state: "waiting_for_mic",
        can_finish: canFinish,
        can_set_volume: canSetVolume,
      }),
      run: async () => true,
      inputs: null,
      starting: false,
      micError: null,
      disconnected: false,
      busy: false,
      ...overrides,
    },
    global: {
      plugins: [i18n],
      stubs: { RcPhoneHandover: true, RcCalibration: true },
    },
  });
  const finish = () =>
    wrapper.findAll("button").find((button) => button.text() === "Finish");
  return { wrapper, finish };
}

describe("RcMicStep", () => {
  it("offers to finish with the kept spots when the microphone is lost mid measurement", async () => {
    const { wrapper, finish } = mountStep(true);

    expect(wrapper.text()).toContain(
      "The microphone disconnected. Connect it again, or finish with the spots you have.",
    );
    await finish()!.trigger("click");

    expect(wrapper.emitted("finish")).toHaveLength(1);
  });

  it("hands the running session to the phone", () => {
    const { wrapper } = mountStep(false);

    expect(
      wrapper.findComponent({ name: "RcPhoneHandover" }).props("sessionId"),
    ).toBe(roomCorrectionSession().session_id);
  });

  it("offers no calibration change once a spot is kept", () => {
    const { wrapper } = mountStep(true, { canSetVolume: false, inputs: [] });

    expect(wrapper.findComponent({ name: "RcCalibration" }).exists()).toBe(
      false,
    );
  });

  it("offers a calibration only where this client records itself", () => {
    const calibration = (inputs: [] | null) =>
      mountStep(false, { inputs })
        .wrapper.findComponent({ name: "RcCalibration" })
        .exists();

    expect(calibration([])).toBe(true);
    expect(calibration(null)).toBe(false);
  });

  it("says that the microphone went away before a spot is kept", () => {
    const { wrapper } = mountStep(false, { disconnected: true });

    expect(wrapper.text()).toContain(
      "The microphone disconnected. Connect it again to go on.",
    );
  });

  it("opens the app on a phone, which cannot scan its own screen", () => {
    store.deviceType = "phone";
    const { wrapper } = mountStep(false);

    expect(
      wrapper.findComponent({ name: "RcPhoneHandover" }).props("onThisPhone"),
    ).toBe(true);
    expect(wrapper.text()).not.toContain("Scan the code");
  });

  it("offers no finish before a spot is kept", () => {
    const { wrapper, finish } = mountStep(false);

    expect(finish()).toBeUndefined();
    expect(wrapper.text()).not.toContain("The microphone disconnected");
  });

  it("asks to pick a microphone on a computer that can record", async () => {
    const inputs = [
      { id: "usb", name: "USB microphone", isDefault: true, channels: 1 },
    ];
    const { wrapper } = mountStep(false, { inputs });

    expect(wrapper.text()).toContain("Pick a microphone to continue");
    expect(wrapper.text()).not.toContain("Waiting for the microphone");

    await wrapper.setProps({ starting: true });

    expect(wrapper.text()).toContain("Waiting for the microphone");
  });

  it.each([
    ["the phone", null],
    ["an input to be plugged in", []],
  ])("waits for %s without an input to pick", (_, inputs) => {
    const { wrapper } = mountStep(false, { inputs });

    expect(wrapper.text()).toContain("Waiting for the microphone");
  });
});
