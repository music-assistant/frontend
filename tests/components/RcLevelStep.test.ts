import RcLevelStep from "@/components/room-correction/RcLevelStep.vue";
import { Slider } from "@/components/ui/slider";
import type { RoomCorrectionLevelHint } from "@/composables/room-correction/types";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

enableAutoUnmount(afterEach);

const session = (hint: RoomCorrectionLevelHint | null) =>
  roomCorrectionSession({
    state: "level",
    live_level: hint && {
      snr_db: 20,
      hint,
      seconds_left: 40,
      timed_out: false,
    },
  });

const VOLUME_STUB = { template: "<div />", methods: { flush() {} } };

function mountStep(hint: RoomCorrectionLevelHint | null, volume = false) {
  return mount(RcLevelStep, {
    props: { session: session(hint), canStopCapture: false, busy: false },
    global: {
      plugins: [i18n],
      stubs: {
        RcMicStatus: true,
        ...(volume ? {} : { RcTestVolume: VOLUME_STUB }),
      },
    },
  });
}

describe("RcLevelStep", () => {
  it("puts Continue in the noise button's place once the level was good", async () => {
    const wrapper = mountStep("too_quiet");
    const actions = () =>
      wrapper
        .findAll("button")
        .map((button) => button.text())
        .filter((text) => text !== "Cancel" && text !== "Continue anyway");

    expect(actions()).toEqual(["Stop noise"]);

    await wrapper.setProps({ session: session("good") });
    await wrapper.setProps({ session: session("too_quiet") });
    expect(actions()).toEqual(["Continue"]);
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
