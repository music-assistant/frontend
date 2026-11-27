import type {
  RoomCorrectionAboutRoom,
  RoomCorrectionCentering,
  RoomCorrectionRingingMode,
} from "@/composables/room-correction/types";
import {
  aboutRoomView,
  alsoFound,
  centeredCurves,
  roomFindings,
  unchangedRanges,
  type AboutRoomView,
} from "@/helpers/about_room";
import { AudioChannel } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { roomCorrectionResult } from "../../tests/fixtures/roomCorrection";

const ROOM: RoomCorrectionAboutRoom = {
  freq_hz: [100, 1000],
  channels: { FL: { before_db: [0, 0], after_db: [0, 0] } },
};

const VIEW: AboutRoomView = {
  room: ROOM,
  ringing: [],
  centering: null,
  timing: null,
  summary: { corrected_range_hz: [50, 4700], unchanged_ranges_hz: [] },
  reflections: [],
  speakerBass: false,
  earlySound: {},
  variant: "parametric",
  seat: true,
};

describe("aboutRoomView", () => {
  const ringing: RoomCorrectionRingingMode[] = [
    { freq_hz: 129, channels: [AudioChannel.FL], before_s: 0.4, after_s: 0.1 },
  ];
  const view = (ringingCorrection: boolean) =>
    aboutRoomView({
      mode: "seat",
      result: roomCorrectionResult({
        ringing,
        design: {
          sound: { preset: "neutral", bass_db: 0, treble_db: 0 },
          options: { ringing_correction: ringingCorrection },
        },
      }),
    });

  it("claims no shorter ringing once ringing correction is off", () => {
    expect(view(true).ringing).toEqual(ringing);
    expect(view(false).ringing).toEqual([]);
  });
});

describe("alsoFound", () => {
  const balance = (centering: RoomCorrectionCentering, seat = true) =>
    alsoFound({ ...VIEW, centering, seat }).find(
      (item) => item.key === "balance",
    );

  it("names an arrival difference between the speakers from 0.1 ms only", () => {
    expect(
      balance({ level_db: 0.2, delay_ms: 0.09, delay_applied: true }),
    ).toBeUndefined();
    // spots around a room have no one distance to the speakers
    expect(
      balance({ level_db: 0.2, delay_ms: 3.2, delay_applied: false }, false),
    ).toBeUndefined();
    expect(
      balance({ level_db: 0.2, delay_ms: 0.42, delay_applied: true }),
    ).toMatchObject({
      title: "The left speaker reaches you first.",
      text: "The left speaker is heard 0.42 ms before the right speaker. The correction holds it back to match.",
      status: "Corrected",
    });
  });

  it("names the louder speaker as corrected only in a seat session", () => {
    const louder = { level_db: 1.6, delay_ms: 0.05, delay_applied: false };
    expect(balance(louder)).toMatchObject({
      title: "The right speaker is slightly louder.",
      text: "By 1.6 dB at your seat. The correction turns it down to match.",
      status: "Corrected",
    });
    expect(balance(louder, false)).toMatchObject({
      text: "By 1.6 dB, combined over the spots you measured.",
      status: "Not corrected",
    });
  });

  it("says what the picked timing version leaves of the late bass, by the later speaker", () => {
    const timing = {
      FL: { before_ms: 21.4, after_ms: { bass_timing: 4.2, full_timing: 1 } },
      FR: { before_ms: 18.6, after_ms: { bass_timing: 6.8, full_timing: 2.4 } },
    };
    const late = (variant: AboutRoomView["variant"]) =>
      alsoFound({ ...VIEW, timing, variant }).find(
        (item) => item.key === "bass_timing",
      );

    expect(late("parametric")).toMatchObject({
      text: "21 ms on the left, 19 ms on the right. Bass timing brings it to about 7 ms.",
      status: "Optional, in Advanced settings",
    });
    expect(late("full_timing")).toMatchObject({
      text: "21 ms on the left, 19 ms on the right. Full timing brings it to about 2 ms.",
      status: "Corrected",
    });
  });
});

describe("alsoFound without the usual pair or gain", () => {
  const titles = (view: Partial<AboutRoomView>) =>
    alsoFound({ ...VIEW, ...view }).map((item) => item.title);

  it("says how late the bass of a single speaker is", () => {
    const [late] = alsoFound({
      ...VIEW,
      timing: { ALL: { before_ms: 21.4, after_ms: { bass_timing: 4.2 } } },
    });
    expect(late).toMatchObject({
      text: "By about 21 ms. Bass timing brings it to about 4 ms.",
      channels: [AudioChannel.ALL],
    });
  });

  it("calls no bass late that the timing version would not make earlier", () => {
    const timing = {
      FL: { before_ms: 4.4, after_ms: { bass_timing: 4 } },
      FR: { before_ms: 3.1, after_ms: { bass_timing: 3 } },
    };
    expect(titles({ timing })).toEqual([]);
  });

  it("names a speaker that changes its own bass, and echoes only without a graph", () => {
    const reflections = [
      { extra_cm: 120, channels: [AudioChannel.FL], spots: 3, spots_total: 5 },
    ];
    expect(titles({ speakerBass: true, reflections })).toEqual([
      "The speaker changes its own bass.",
      "Echo near the left speaker",
    ]);
    expect(
      titles({ reflections, earlySound: { FL: { ms: [0], db: [0] } } }),
    ).toEqual([]);
  });
});

describe("unchangedRanges", () => {
  it("names what lies around and between the corrected notes", () => {
    expect(
      unchangedRanges({
        corrected_range_hz: [50, 4700],
        unchanged_ranges_hz: [[1700, 1900]],
      }),
    ).toEqual([
      [20, 50],
      [1700, 1900],
      [4700, 20000],
    ]);
  });

  it("leaves the whole audible range unchanged when nothing is corrected", () => {
    expect(
      unchangedRanges({ corrected_range_hz: null, unchanged_ranges_hz: [] }),
    ).toEqual([[20, 20000]]);
  });
});

describe("roomFindings", () => {
  const mode = (
    freq_hz: number,
    before_s: number,
    after_s: number,
  ): RoomCorrectionRingingMode => ({
    freq_hz,
    channels: [AudioChannel.FL],
    before_s,
    after_s,
  });

  it("numbers the ringing notes the correction shortens by 0.05 s or more, then the echoes", () => {
    const findings = roomFindings({
      ...VIEW,
      ringing: [mode(40, 0.3, 0.26), mode(60, 0.3, 0.24), mode(129, 0.4, 0.1)],
      reflections: [
        {
          extra_cm: 120,
          channels: [AudioChannel.FL],
          spots: 3,
          spots_total: 5,
        },
      ],
    });

    expect(findings.map((item) => [item.number, item.chart, item.at])).toEqual([
      [1, "response", 60],
      [2, "response", 129],
      [3, "early", 120 / 34.3],
    ]);
    expect(findings[2]).toMatchObject({
      title: "Echo near the left speaker",
      text: "A hard surface sends the sound a second time. It travels 120 cm further and arrives 3.5 ms late. Heard at 3 of 5 spots.",
    });
  });

  it("names no direction for the echo of a single speaker", () => {
    const [echo] = roomFindings({
      ...VIEW,
      reflections: [
        {
          extra_cm: 120,
          channels: [AudioChannel.ALL],
          spots: 1,
          spots_total: 1,
        },
      ],
    });

    expect(echo.title).toBe("Echo from a nearby surface");
  });
});

describe("centeredCurves", () => {
  it("moves both curves of a speaker by the mean of its measured curve from 200 Hz to 2 kHz", () => {
    const curves = centeredCurves({
      freq_hz: [100, 200, 2000, 5000],
      channels: {
        FL: { before_db: [9, 4, 6, 9], after_db: [5, 5, 5, 5] },
      },
    });

    expect(curves.FL).toEqual({ before: [4, -1, 1, 4], after: [0, 0, 0, 0] });
  });
});
