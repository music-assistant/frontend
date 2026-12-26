import RcLevelStep from "@/components/room-correction/RcLevelStep.vue";
import { Slider } from "@/components/ui/slider";
import type {
  RoomCorrectionLevelHint,
  RoomCorrectionSession,
} from "@/composables/room-correction/types";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

enableAutoUnmount(afterEach);

const session = (
  hint: RoomCorrectionLevelHint | null,
  overrides: Partial<RoomCorrectionSession> = {},
  secondsLeft = 40,
) =>
  roomCorrectionSession({
    state: "level",
    live_level: hint && {
      snr_db: 20,
      hint,
      seconds_left: secondsLeft,
      timed_out: false,
    },
    ...overrides,
  });

const VOLUME_STUB = { template: "<div />", methods: { flush() {} } };

function mountStep(hint: RoomCorrectionLevelHint | null, volume = false) {
  return mount(RcLevelStep, {
    props: {
      session: session(hint),
      canStopCapture: false,
      canGoBack: false,
      run: vi.fn(),
      busy: false,
    },
    global: {
      plugins: [i18n],
      stubs: {
        RcMicStatus: true,
        RcCalibration: true,
        ...(volume ? {} : { RcTestVolume: VOLUME_STUB }),
      },
    },
  });
}

type Step = ReturnType<typeof mountStep>;
const button = (wrapper: Step, text: string) =>
  wrapper.findAll("button").find((item) => item.text() === text);
const canContinue = (wrapper: Step) =>
  button(wrapper, "Continue")!.attributes("disabled") === undefined;

describe("RcLevelStep", () => {
  it("keeps Stop noise in reach and Continue enabled once the level was good", async () => {
    const wrapper = mountStep("too_quiet");
    expect(button(wrapper, "Stop noise")).toBeDefined();
    expect(canContinue(wrapper)).toBe(false);

    await wrapper.setProps({ session: session("good") });
    expect(button(wrapper, "Stop noise")).toBeDefined();
    expect(canContinue(wrapper)).toBe(true);

    // a level near the limit
    await wrapper.setProps({ session: session("too_quiet") });
    expect(canContinue(wrapper)).toBe(true);
    await button(wrapper, "Stop noise")!.trigger("click");
    expect(wrapper.emitted("stop")).toHaveLength(1);
  });

  it("offers the noise again beside Continue after it ended at a good level", async () => {
    const wrapper = mountStep("good");

    await wrapper.setProps({ session: session("good", { state: "ready" }) });

    expect(canContinue(wrapper)).toBe(true);
    await button(wrapper, "Start noise again")!.trigger("click");
    expect(wrapper.emitted("start")).toHaveLength(1);
  });

  it("calls a level good only once the noise played at the new volume", async () => {
    const wrapper = mountStep("good");

    // the server sends the level of the old volume along with the new volume
    await wrapper.setProps({ session: session("good", { volume: 60 }) });
    expect(wrapper.text()).not.toContain("Good level");
    expect(canContinue(wrapper)).toBe(false);

    // the last second it judged still has the old volume in it
    await wrapper.setProps({ session: session("good", { volume: 60 }, 39) });
    expect(canContinue(wrapper)).toBe(false);

    await wrapper.setProps({ session: session("good", { volume: 60 }, 38) });
    expect(wrapper.text()).toContain("Good level");
    expect(canContinue(wrapper)).toBe(true);
  });

  it.each<RoomCorrectionLevelHint>(["good", "too_loud"])(
    "drops a %s level when the volume changes after the noise ended",
    async (hint) => {
      const wrapper = mountStep(hint);
      await wrapper.setProps({ session: session(hint, { state: "ready" }) });

      await wrapper.setProps({
        session: session(hint, { state: "ready", volume: 1 }),
      });

      expect(wrapper.text()).toContain("Start the noise");
      expect(wrapper.text()).not.toContain("20 dB");
      expect(canContinue(wrapper)).toBe(false);
      expect(button(wrapper, "Start noise again")).toBeDefined();
    },
  );

  it("offers Back instead of Cancel to a user who came from a refused spot", async () => {
    const wrapper = mountStep(null);
    expect(button(wrapper, "Back")).toBeUndefined();

    await wrapper.setProps({ canGoBack: true });
    expect(button(wrapper, "Cancel")).toBeUndefined();
    await button(wrapper, "Back")!.trigger("click");

    expect(wrapper.emitted("back")).toHaveLength(1);
    expect(wrapper.emitted("cancel")).toBeUndefined();
  });

  it("offers Continue anyway only once a level that is not good was heard", async () => {
    const wrapper = mountStep(null);
    const link = () =>
      wrapper
        .findAll("button")
        .find((button) => button.text() === "Continue anyway")!;

    expect(link().classes()).toContain("invisible");

    await wrapper.setProps({ session: session("not_heard") });
    expect(link().classes()).not.toContain("invisible");
    await link().trigger("click");
    expect(wrapper.emitted("continue")).toHaveLength(1);

    await wrapper.setProps({ session: session("good") });
    expect(link().classes()).toContain("invisible");
  });

  it("sends a volume released just before Continue ahead of it", async () => {
    const wrapper = mountStep("good", true);
    const order: string[] = [];
    await wrapper.setProps({
      onSetVolume: (volume: number) => order.push(`volume ${volume}`),
      onContinue: () => order.push("continue"),
    });

    wrapper.findComponent(Slider).vm.$emit("valueCommit", [42]);
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Continue")!
      .trigger("click");

    expect(order).toEqual(["volume 42", "continue"]);
  });
});
