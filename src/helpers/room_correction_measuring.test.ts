import { describe, expect, it } from "vitest";
import type {
  RoomCorrectionIssue,
  RoomCorrectionIssueCode,
  RoomCorrectionSession,
} from "@/composables/room-correction/types";
import { AudioChannel } from "@/plugins/api/interfaces";
import { roomCorrectionSession } from "../../tests/fixtures/roomCorrection";
import {
  deviceSuffix,
  hasRecorded,
  issueMessage,
  measuringScreen,
  takesCalibration,
} from "./room_correction_measuring";

const UNKNOWN = "Something went wrong with this measurement. Try again.";

const ISSUE_CODES: Record<Exclude<RoomCorrectionIssueCode, "unknown">, true> = {
  clipping: true,
  gain_control_compensated: true,
  gain_control_unchecked: true,
  gain_control_uncorrectable: true,
  impulse_noise: true,
  level_dependent: true,
  phone_moved: true,
  phone_unsteady: true,
  recording_hiccup: true,
  recording_repaired: true,
  same_spot: true,
  speaker_changed: true,
  speaker_limiter: true,
  speaker_not_heard: true,
  speaker_rate_unsteady: true,
  sudden_sound: true,
  too_noisy: true,
};

const issue = (
  code: RoomCorrectionIssueCode,
  fields: Partial<RoomCorrectionIssue> = {},
): RoomCorrectionIssue => ({
  code,
  severity: "repeat",
  channel: null,
  spot: null,
  cause: null,
  ranges_hz: null,
  ...fields,
});
type IssueSession = Parameters<typeof issueMessage>[1];
const seat: IssueSession = { mode: "seat", spots: [] };
const room: IssueSession = { mode: "room", spots: [] };

describe("issueMessage", () => {
  it("has a text of its own for every issue code, severity and mode", () => {
    for (const code of Object.keys(ISSUE_CODES) as RoomCorrectionIssueCode[]) {
      for (const severity of ["info", "repeat"] as const) {
        for (const session of [seat, room]) {
          const text = issueMessage(issue(code, { severity }), session);
          expect(text, code).not.toBe(UNKNOWN);
        }
      }
    }
  });

  it("falls back to a general text for a code it does not know", () => {
    expect(issueMessage(issue("unknown"), seat)).toBe(UNKNOWN);
  });

  it("asks for a lower test volume only when a limiting speaker needs another try", () => {
    expect(issueMessage(issue("speaker_limiter"), seat)).toContain(
      "Lower the test volume and measure this spot again.",
    );
    expect(
      issueMessage(issue("speaker_limiter", { severity: "info" }), seat),
    ).toContain("Use a lower test volume next time.");
  });

  it("measures a limiting speaker's spot again at the same volume once a spot is kept", () => {
    const kept: IssueSession = {
      ...seat,
      spots: [{ index: 0, status: "ok", issues: [] }],
    };

    expect(issueMessage(issue("speaker_limiter"), kept)).toContain(
      "Measure this spot again, or leave it out with Continue anyway.",
    );
  });

  it("names the earlier spot of a same spot issue counting from 1, with the mode's distance", () => {
    expect(issueMessage(issue("same_spot", { spot: 0 }), seat)).toBe(
      "The microphone has not moved since spot 1. Move it about 20 cm (8 in), then measure again.",
    );
    expect(issueMessage(issue("same_spot", { spot: 2 }), room)).toContain(
      "since spot 3. Move it about 1 m (3 ft)",
    );
  });

  it("words a noise during the quiet check as a note, not a request to try again", () => {
    expect(issueMessage(issue("too_noisy", { severity: "info" }), seat)).toBe(
      "Something made a noise during the quiet check.",
    );
  });

  it("names the bass for a change with the volume below 250 Hz, and no band for one that spans several", () => {
    const changes = (ranges: [number, number][]) =>
      issueMessage(
        issue("level_dependent", {
          severity: "info",
          channel: AudioChannel.FL,
          ranges_hz: ranges,
        }),
        seat,
      );

    expect(changes([[80, 210]])).toContain(
      "The sound of the left speaker changes with its volume, mostly in the bass.",
    );
    expect(
      changes([
        [80, 210],
        [3000, 5000],
      ]),
    ).toContain("changes with its volume. Turn off");
  });

  it("names the band a steady noise covers", () => {
    expect(
      issueMessage(
        issue("too_noisy", { cause: "steady_noise", ranges_hz: [[63, 250]] }),
        seat,
      ),
    ).toBe("Steady noise covers 63 Hz to 250 Hz. Turn it off and try again.");
  });

  it("tells a weak speaker apart from a noisy quiet check, though both are notes", () => {
    expect(
      issueMessage(
        issue("too_noisy", {
          severity: "info",
          channel: AudioChannel.FR,
          cause: "weak_speaker",
          ranges_hz: [[20, 70]],
        }),
        seat,
      ),
    ).toBe(
      "The right speaker plays little below 70 Hz, so the correction starts from there.",
    );
  });
});

describe("takesCalibration", () => {
  const capture = (platform: "android" | "desktop") => ({
    connected: true,
    platform,
    model: "",
    level_dbfs: null,
  });

  it.each([
    { canSetVolume: true, platform: null, takes: true },
    { canSetVolume: true, platform: "desktop", takes: true },
    { canSetVolume: true, platform: "android", takes: false },
    { canSetVolume: false, platform: "desktop", takes: false },
  ] as const)(
    "with a $platform microphone and can_set_volume $canSetVolume: $takes",
    ({ canSetVolume, platform, takes }) => {
      expect(
        takesCalibration({
          can_set_volume: canSetVolume,
          capture: platform && capture(platform),
          calibration: null,
        }),
      ).toBe(takes);
    },
  );

  it("lets a phone drop the calibration picked before it connected", () => {
    expect(
      takesCalibration({
        can_set_volume: true,
        capture: capture("android"),
        calibration: { calibration_id: "cal-1", name: "35U680.txt" },
      }),
    ).toBe(true);
  });
});

describe("measuringScreen", () => {
  const connected = {
    connected: true,
    platform: "android",
    model: "Galaxy S23",
    level_dbfs: null,
  } as const;
  const screenOf = (
    overrides: Partial<RoomCorrectionSession>,
    settingVolume = false,
    backAtSpot = false,
  ) =>
    measuringScreen(
      roomCorrectionSession({ capture: connected, ...overrides }),
      settingVolume,
      backAtSpot,
    );
  const refusedSpot: Partial<RoomCorrectionSession> = {
    state: "spot_done",
    spots: [{ index: 0, status: "repeat", issues: [] }],
  };

  it("asks for a microphone until one is connected, also after it was lost between spots", () => {
    expect(screenOf({ state: "waiting_for_mic", capture: null })).toBe("mic");
    expect(
      screenOf({ state: "waiting_for_mic", capture: null, can_finish: true }),
    ).toBe("mic");
  });

  it("sets the test volume before the microphone check", () => {
    expect(screenOf({ state: "ready", phone_checked: false })).toBe("volume");
    expect(screenOf({ state: "level", phone_checked: false })).toBe("volume");
    expect(screenOf({ state: "phone_check", phone_checked: false })).toBe(
      "check",
    );
  });

  it("keeps a refused check on screen until the noise starts again", () => {
    const refused: Partial<RoomCorrectionSession> = {
      state: "ready",
      phone_checked: false,
      checks: {
        quiet: { ok: false },
        quiet_live: null,
        level: null,
        self_test: null,
      },
      issues: [
        {
          code: "too_noisy",
          severity: "repeat",
          channel: null,
          spot: null,
          cause: null,
          ranges_hz: null,
        },
      ],
    };

    expect(screenOf(refused)).toBe("check");
    expect(screenOf({ ...refused, state: "level" })).toBe("volume");
  });

  it("goes back to the volume from a refused spot, and stays there once the volume changed", () => {
    expect(screenOf(refusedSpot)).toBe("spots");
    expect(screenOf(refusedSpot, true)).toBe("volume");
    // a new volume clears the microphone check
    expect(screenOf({ ...refusedSpot, phone_checked: false })).toBe("volume");
  });

  it("returns to the refused spot after a new volume, until its microphone check runs", () => {
    const changed = { ...refusedSpot, phone_checked: false };

    expect(screenOf(changed, false, true)).toBe("spots");
    // setting the volume once more
    expect(screenOf(changed, true, true)).toBe("volume");
    expect(screenOf({ ...changed, state: "phone_check" }, false, true)).toBe(
      "check",
    );
    expect(
      screenOf(
        { ...changed, state: "waiting_for_mic", capture: null },
        false,
        true,
      ),
    ).toBe("mic");
  });
});

describe("hasRecorded", () => {
  const fresh = roomCorrectionSession({
    state: "ready",
    phone_checked: false,
    spots: [],
  });
  const noise = { ...fresh, state: "level" } as const;
  const check = { ...fresh, state: "phone_check" } as const;

  it("is false until the first recording is done", () => {
    expect(hasRecorded({ ...fresh, state: "waiting_for_mic" })).toBe(false);
    expect(hasRecorded(fresh)).toBe(false);
    expect(hasRecorded(noise, fresh)).toBe(false);
    expect(
      hasRecorded({
        ...check,
        checks: { ...check.checks, quiet_live: { limit_dbfs: null } },
      }),
    ).toBe(false);
  });

  it("is true once the silence, a check or a spot was recorded", () => {
    expect(hasRecorded(check)).toBe(true);
    expect(
      hasRecorded({
        ...fresh,
        checks: { ...fresh.checks, quiet: { ok: true } },
      }),
    ).toBe(true);
    expect(hasRecorded(roomCorrectionSession())).toBe(true);
  });

  it("counts the noise of the volume step only when it ended by itself or on Stop", () => {
    expect(hasRecorded(fresh, noise)).toBe(true);
    expect(hasRecorded({ ...fresh, state: "cancelled" }, noise)).toBe(false);
    expect(hasRecorded({ ...fresh, error: "capture_lost" }, noise)).toBe(false);
    expect(hasRecorded({ ...fresh, session_id: "session-2" }, noise)).toBe(
      false,
    );
  });
});

describe("deviceSuffix", () => {
  it.each([
    ["no microphone yet", null, "_other"],
    ["a phone", "android", ""],
    ["the desktop app", "desktop", "_mic"],
  ] as const)("names the device of %s", (_, platform, suffix) => {
    const capture = platform && {
      connected: true,
      platform,
      model: "",
      level_dbfs: null,
    };

    expect(deviceSuffix({ capture })).toBe(suffix);
  });
});
