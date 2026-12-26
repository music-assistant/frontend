import { afterEach, describe, expect, it } from "vitest";
import type {
  RoomCorrectionErrorCode,
  RoomCorrectionProfile,
  RoomCorrectionResult,
} from "@/composables/room-correction/types";
import api from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { PlayerType } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import {
  commandErrorMessage,
  designOptionKeys,
  errorMessage,
  formatFrequency,
  profileDetails,
  signedDb,
  withKeptRecordings,
  unlessGone,
} from "./room_correction";
import { player } from "../../tests/fixtures/player";

const UNKNOWN = "Something went wrong. Try again.";

// session_exists starts the replace question and never shows as a text
const ERROR_CODES: Record<
  Exclude<RoomCorrectionErrorCode, "unknown" | "session_exists">,
  true
> = {
  no_volume_control: true,
  grouped_player: true,
  multi_channel_output: true,
  room_mode: true,
  quick: true,
  phase_unusable: true,
  no_capture: true,
  capture_lost: true,
  invalid_state: true,
  unknown_session: true,
  unknown_profile: true,
  unknown_variant: true,
  too_few_spots: true,
  playback_failed: true,
  analysis_failed: true,
  replaced: true,
  invalid_calibration: true,
  no_pair_cancel: true,
  not_adjustable: true,
  unsaved_result: true,
  idle_closed: true,
};
// the blind comparison's codes are no values of the error enum
const BLIND_ERROR_CODES = [
  "listen_longer",
  "between_tracks",
  "restarting_player",
];

describe("errorMessage", () => {
  it("has a text of its own for every error code", () => {
    for (const code of [...Object.keys(ERROR_CODES), ...BLIND_ERROR_CODES]) {
      expect(errorMessage(code), code).not.toBe(UNKNOWN);
    }
  });

  it("falls back to a general text for a code it does not know", () => {
    expect(errorMessage("new_server_code")).toBe(UNKNOWN);
    expect(errorMessage(null)).toBe(UNKNOWN);
  });

  it("words an idle close for an adjust session, which measures nothing", () => {
    expect(errorMessage("idle_closed", { profile_id: "profile-1" })).toBe(
      "Adjusting closed after 30 minutes without activity.",
    );
    expect(errorMessage("idle_closed", { profile_id: null })).toBe(
      "The measurement closed after 30 minutes without activity.",
    );
  });

  it.each(["replaced", "unknown_session", "idle_closed", "unknown_profile"])(
    "speaks of no measurement when an adjust session ends with %s",
    (code) => {
      expect(errorMessage(code, { profile_id: "profile-1" })).not.toMatch(
        /measurement/i,
      );
    },
  );
});

describe("the reason a player with more than two channels plays no correction", () => {
  const CODE = "multi_channel_output";
  const OUTPUT_TEXT =
    "Room correction does not play while this speaker's output is 5.1 or 7.1. Set its output channels to stereo to use it.";
  const SET_TEXT =
    "Room correction does not play on a player with a center, surround or rear speaker.";

  afterEach(() => {
    delete api.players["player-1"];
  });

  it.each([
    { type: PlayerType.PLAYER, text: OUTPUT_TEXT },
    { type: PlayerType.MULTI_CHANNEL, text: SET_TEXT },
  ])("fits a player of type $type", ({ type, text }) => {
    api.players["player-1"] = player({ player_id: "player-1", type });
    const err = new ApiCommandError(CODE, 12, undefined, { code: CODE });

    expect(errorMessage(CODE, { player_id: "player-1" })).toBe(text);
    expect(commandErrorMessage(err, "player-1")).toBe(text);
  });

  it("leaves the other errors of a set as they are", () => {
    api.players["player-1"] = player({
      player_id: "player-1",
      type: PlayerType.MULTI_CHANNEL,
    });

    expect(errorMessage("grouped_player", { player_id: "player-1" })).toBe(
      "This speaker plays in a group. Ungroup it first.",
    );
  });
});

describe("formatFrequency", () => {
  it("writes kHz with the decimal sign of the language", () => {
    const { locale } = i18n.global;
    const before = locale.value;
    try {
      expect(formatFrequency(1500)).toBe("1.5 kHz");
      expect(formatFrequency(2000)).toBe("2 kHz");
      locale.value = "de";
      expect(formatFrequency(1500)).toBe("1,5 kHz");
    } finally {
      locale.value = before;
    }
  });
});

describe("signedDb", () => {
  it("gives a level that rounds to zero no sign", () => {
    expect([0.04, -0.04, 0.06, -0.06, 3].map(signedDb)).toEqual([
      "0",
      "0",
      "+0.1",
      "-0.1",
      "+3",
    ]);
  });
});

describe("commandErrorMessage", () => {
  it("reads the code from the error data over a localized detail", () => {
    const err = new ApiCommandError("Nicht da", 0, "Nicht da", {
      code: "unknown_profile",
    });

    expect(commandErrorMessage(err)).toBe(
      "This room correction is no longer there.",
    );
  });

  it("keeps the server's text for an error without a known code", () => {
    const err = new ApiCommandError("Player is not available", 0);

    expect(commandErrorMessage(err)).toBe("Player is not available");
  });
});

describe("unlessGone", () => {
  const refusal = (code: string) =>
    Promise.reject(new ApiCommandError("refused", 12, undefined, { code }));

  it("takes a session that is gone already for ended", async () => {
    await expect(unlessGone(refusal("unknown_session"))).resolves.toBe(
      undefined,
    );
  });

  it("passes on why the session could not be ended", async () => {
    await expect(unlessGone(refusal("invalid_state"))).rejects.toThrow(
      "refused",
    );
  });
});

describe("designOptionKeys", () => {
  it("shows the options the server offers in its order, leaving out one this client does not know", () => {
    const fromNewerServer: Pick<RoomCorrectionResult, "available_options"> =
      JSON.parse(
        '{"available_options": ["dip_lift", "new_option", "full_range"]}',
      );

    expect(designOptionKeys(fromNewerServer)).toEqual([
      "dip_lift",
      "full_range",
    ]);
  });
});

describe("profileDetails", () => {
  it("names the version and what differs from the neutral sound", () => {
    const details = profileDetails({
      created_at: Date.now() / 1000,
      variant: "detailed",
      sound: { preset: "warm", bass_db: 3, treble_db: 0 },
    });

    expect(details.split(" · ").slice(1)).toEqual([
      "More detail",
      "Warm, bass +3 dB",
    ]);
  });

  it("leaves out a version and a sound this client has no name for", () => {
    // values of a newer server reach the client as it sent them
    const fromNewerServer: Pick<RoomCorrectionProfile, "variant" | "sound"> =
      JSON.parse(
        '{"variant": "new_version", "sound": {"preset": "new_preset", "bass_db": 0, "treble_db": 0}}',
      );

    const details = profileDetails({
      created_at: Date.now() / 1000,
      ...fromNewerServer,
    });

    expect(details.split(" · ")).toHaveLength(1);
  });
});

describe("withKeptRecordings", () => {
  it("adds that kept recordings stay only for a session that keeps them", () => {
    expect(withKeptRecordings("It ends.", { recordings_kept: false })).toBe(
      "It ends.",
    );
    expect(withKeptRecordings("It ends.", null)).toBe("It ends.");
    expect(withKeptRecordings("It ends.", { recordings_kept: true })).toBe(
      "It ends. Any kept recordings stay on your server for up to 7 days.",
    );
  });
});
