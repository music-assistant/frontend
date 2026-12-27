import RcPhoneCheckStep from "@/components/room-correction/RcPhoneCheckStep.vue";
import type { RoomCorrectionChecks } from "@/composables/room-correction/types";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

function micTestStatus(
  state: "phone_check" | "ready",
  checks: Partial<RoomCorrectionChecks>,
) {
  const step = mount(RcPhoneCheckStep, {
    props: {
      session: roomCorrectionSession({
        state,
        checks: {
          quiet: null,
          quiet_live: null,
          level: null,
          self_test: null,
          ...checks,
        },
      }),
      canStopCapture: false,
      busy: false,
    },
    global: { plugins: [i18n] },
  });
  return step.findAll("li").at(2)?.text();
}

describe("RcPhoneCheckStep", () => {
  it.each(["ready", "spot_done"] as const)(
    "offers another try after a refused check in %s",
    async (state) => {
      const step = mount(RcPhoneCheckStep, {
        props: {
          session: roomCorrectionSession({
            state,
            phone_checked: false,
            checks: {
              quiet: { ok: true },
              quiet_live: null,
              level: { ok: false, hint: "too_quiet" },
              self_test: null,
            },
          }),
          canStopCapture: false,
          busy: false,
        },
        global: { plugins: [i18n] },
      });

      expect(step.text()).toContain("Turning the test volume up");
      await step
        .findAll("button")
        .find((button) => button.text() === "Try again")!
        .trigger("click");
      expect(step.emitted("tryAgain")).toHaveLength(1);
    },
  );

  it("shows the microphone test as not checked when the level check gave none", () => {
    const level = { ok: true, hint: null };

    expect(
      micTestStatus("phone_check", { quiet: { ok: true }, level }),
    ).toContain("Not checked");
    expect(micTestStatus("ready", { quiet: { ok: true }, level })).toContain(
      "Not checked",
    );
  });

  it("keeps the microphone test waiting until the level check is done", () => {
    expect(micTestStatus("phone_check", { quiet: { ok: true } })).toContain(
      "Waiting",
    );
  });
});
