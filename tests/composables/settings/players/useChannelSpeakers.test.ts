import { useChannelSpeakers } from "@/composables/settings/players/useChannelSpeakers";
import type { SpeakerChannelCounts } from "@/helpers/multi_channel";
import { ChannelLayout, SpeakerChannel } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { ref } from "vue";
import { WIDE_LAYOUTS } from "../../../fixtures/multiChannelLayouts";

const {
  BACK_LEFT,
  FRONT_CENTER,
  FRONT_LEFT,
  FRONT_RIGHT,
  LFE,
  SIDE_LEFT,
  SIDE_RIGHT,
} = SpeakerChannel;
const {
  LAYOUT_2_1,
  LAYOUT_3_0,
  LAYOUT_3_1,
  LAYOUT_5_0,
  LAYOUT_5_1,
  LAYOUT_7_1,
} = ChannelLayout;

/** The speakers of a new player in a layout, with this speaker on its first channel. */
function speakersOf(counts: SpeakerChannelCounts, layout: ChannelLayout) {
  const result = useChannelSpeakers(ref("this"), ref(counts));
  result.reset(WIDE_LAYOUTS);
  result.setLayout(layout);
  return result;
}

describe("useChannelSpeakers", () => {
  it("starts on the first layout, with this speaker on its first channel", () => {
    const { channels, isOnlyChannelOfPlayer, layout, reset, speakers } =
      speakersOf({}, LAYOUT_5_1);

    reset(WIDE_LAYOUTS);

    expect(layout.value).toBe(ChannelLayout.STEREO);
    expect(channels.value).toEqual([FRONT_LEFT, FRONT_RIGHT]);
    expect(speakers.value).toEqual({ [FRONT_LEFT]: "this" });
    expect(isOnlyChannelOfPlayer(FRONT_LEFT)).toBe(true);
    expect(isOnlyChannelOfPlayer(FRONT_RIGHT)).toBe(false);
  });

  it.each([
    [LAYOUT_3_0, [1, 2, 3], 2],
    [LAYOUT_5_1, [1, 2, 6], 2],
    [LAYOUT_5_1, [1, 2, 4, 6], 4],
    [LAYOUT_7_1, [1, 2, 6], 6],
    [LAYOUT_7_1, [1, 2, 8], 2],
  ])(
    "has room in %s for a speaker that plays %j on %i channels, never on all",
    (layout, counts, max) => {
      const { channels, isTaken, misfits, pickSpeaker, speakers } = speakersOf(
        { this: [1, 2], amp: counts },
        layout,
      );
      const rows = channels.value.slice(1);
      for (const channel of rows.slice(0, max)) {
        expect(isTaken("amp", channel)).toBe(false);
        pickSpeaker(channel, "amp");
      }

      expect(
        Object.values(speakers.value).filter((speaker) => speaker === "amp"),
      ).toHaveLength(max);
      expect(misfits.value).toEqual([]);
      expect(isTaken("amp", FRONT_LEFT)).toBe(true);
      // the channels it has stay its own
      expect(isTaken("amp", rows[0])).toBe(false);
    },
  );

  it("tells which count a speaker can not play, and those it can in the layout", () => {
    const { clearChannel, misfits, pickSpeaker } = speakersOf(
      { this: [1, 2], amp: [1, 2, 6, 8] },
      LAYOUT_7_1,
    );
    for (const channel of [FRONT_RIGHT, FRONT_CENTER, LFE]) {
      pickSpeaker(channel, "amp");
    }

    expect(misfits.value).toEqual([
      { player_id: "amp", picked: 3, playable: [1, 2, 6] },
    ]);
    clearChannel(LFE);
    expect(misfits.value).toEqual([]);
  });

  it("finds no misfit in rows without a speaker", () => {
    const { clearChannel, misfits, pickSpeaker, swapChannels } = speakersOf(
      { this: [1, 2] },
      LAYOUT_3_0,
    );
    pickSpeaker(FRONT_CENTER, "this");
    clearChannel(FRONT_LEFT);

    swapChannels();

    expect(misfits.value).toEqual([]);
  });

  it("moves a speaker that plays one channel to the row it is picked on", () => {
    const { isTaken, pickSpeaker, speakers } = speakersOf(
      { this: [1], mono: [1] },
      LAYOUT_5_1,
    );
    pickSpeaker(LFE, "mono");
    expect(isTaken("mono", FRONT_CENTER)).toBe(false);

    pickSpeaker(FRONT_CENTER, "mono");
    expect(speakers.value).toEqual({
      [FRONT_LEFT]: "this",
      [FRONT_CENTER]: "mono",
    });
    // this speaker has no picker of its own on its only row, so it has to stay free too
    expect(isTaken("this", FRONT_CENTER)).toBe(false);
    pickSpeaker(FRONT_CENTER, "this");
    expect(speakers.value).toEqual({
      [FRONT_LEFT]: "mono",
      [FRONT_CENTER]: "this",
    });
  });

  it("puts only a speaker that plays two on left and right of a 2.1", () => {
    const { pickSpeaker, speakers } = speakersOf(
      { this: [1, 2], amp: [1, 6] },
      LAYOUT_2_1,
    );
    pickSpeaker(FRONT_RIGHT, "this");
    expect(speakers.value).toEqual({
      [FRONT_LEFT]: "this",
      [FRONT_RIGHT]: "this",
    });

    pickSpeaker(FRONT_LEFT, "amp");
    pickSpeaker(FRONT_RIGHT, "amp");
    expect(speakers.value).toEqual({
      [FRONT_LEFT]: "this",
      [FRONT_RIGHT]: "amp",
    });
  });

  it("keeps a speaker on what it can play in the next layout", () => {
    const { misfits, pickSpeaker, setLayout, speakers } = speakersOf(
      { this: [1, 2], amp: [1, 2, 6] },
      LAYOUT_7_1,
    );
    pickSpeaker(BACK_LEFT, "this");
    for (const channel of [
      FRONT_LEFT,
      FRONT_RIGHT,
      FRONT_CENTER,
      LFE,
      SIDE_LEFT,
      SIDE_RIGHT,
    ]) {
      pickSpeaker(channel, "amp");
    }

    setLayout(LAYOUT_5_0);

    expect(speakers.value).toEqual({
      [FRONT_LEFT]: "amp",
      [FRONT_RIGHT]: "amp",
      [FRONT_CENTER]: "this",
    });
    expect(misfits.value).toEqual([]);
  });

  it("knows whether a speaker can be on more than two channels of the layout", () => {
    const { canShareChannels, canShareMoreThanTwo, setLayout } = speakersOf(
      { this: [1, 2], amp: [1, 2, 4] },
      LAYOUT_5_1,
    );
    expect([canShareChannels.value, canShareMoreThanTwo.value]).toEqual([
      true,
      true,
    ]);

    // four would be every channel
    setLayout(LAYOUT_3_1);
    expect(canShareMoreThanTwo.value).toBe(false);
    setLayout(LAYOUT_2_1);
    expect([canShareChannels.value, canShareMoreThanTwo.value]).toEqual([
      true,
      false,
    ]);
    setLayout(ChannelLayout.STEREO);
    expect(canShareChannels.value).toBe(false);
  });
});
