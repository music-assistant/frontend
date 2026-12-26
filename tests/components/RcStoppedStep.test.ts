import RcStoppedStep from "@/components/room-correction/RcStoppedStep.vue";
import { Alert } from "@/components/ui/alert";
import type {
  RoomCorrectionErrorCode,
  RoomCorrectionIssue,
} from "@/composables/room-correction/types";
import { issueMessage } from "@/helpers/room_correction_measuring";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const KEPT = "Any kept recordings stay on your server for up to 7 days.";
const REFUSED: RoomCorrectionIssue = {
  code: "speaker_not_heard",
  severity: "refuse",
  channel: null,
  spot: null,
  cause: null,
  ranges_hz: null,
};
const NOT_HEARD = issueMessage(REFUSED, roomCorrectionSession());

describe("RcStoppedStep", () => {
  it.each<[RoomCorrectionErrorCode | null, boolean]>([
    [null, false],
    ["replaced", false],
    ["idle_closed", true],
    ["unknown_session", true],
  ])(
    "for a session cancelled with %s, offers Try again: %s",
    (error, offered) => {
      const wrapper = mount(RcStoppedStep, {
        props: {
          session: roomCorrectionSession({ state: "cancelled", error }),
          message: "",
          recordingsStay: false,
          canTryAgain: true,
        },
        global: { plugins: [i18n] },
      });

      expect(
        wrapper
          .findAll("button")
          .some((button) => button.text() === "Try again"),
      ).toBe(offered);
    },
  );

  it.each<[string, RoomCorrectionIssue[], boolean, string[]]>([
    ["the reason", [], false, ["It failed."]],
    ["that recordings stay", [], true, [`It failed. ${KEPT}`]],
    ["only the issues", [REFUSED], false, [NOT_HEARD]],
    [
      "the issues and that recordings stay",
      [REFUSED],
      true,
      [NOT_HEARD, `It failed. ${KEPT}`],
    ],
  ])("tells %s", (_, issues, recordingsStay, alerts) => {
    const wrapper = mount(RcStoppedStep, {
      props: {
        session: roomCorrectionSession({
          state: "failed",
          recordings_kept: true,
          issues,
        }),
        message: "It failed.",
        recordingsStay,
        canTryAgain: true,
      },
      global: { plugins: [i18n] },
    });

    expect(
      wrapper.findAllComponents(Alert).map((alert) => alert.text()),
    ).toEqual(alerts);
  });

  it("offers no Try again where this client starts no measurement", () => {
    const wrapper = mount(RcStoppedStep, {
      props: {
        session: roomCorrectionSession({
          state: "failed",
          error: "analysis_failed",
        }),
        message: "",
        recordingsStay: false,
        canTryAgain: false,
      },
      global: { plugins: [i18n] },
    });

    expect(wrapper.findAll("button").map((button) => button.text())).toEqual([
      "Close",
    ]);
  });
});
