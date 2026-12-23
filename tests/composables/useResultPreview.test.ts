import type {
  RoomCorrectionErrorCode,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { useResultPreview } from "@/composables/room-correction/useResultPreview";
import { flushPromises } from "@vue/test-utils";
import { nextTick, reactive } from "vue";
import { describe, expect, it, vi } from "vitest";

function preview(initial: RoomCorrectionVariant | null = null) {
  const session = reactive({
    preview: initial,
    error: null as RoomCorrectionErrorCode | null,
    result: { selected: "parametric" as RoomCorrectionVariant },
  });
  const send = vi.fn(async () => true);
  return { session, send, ...useResultPreview(() => session, send) };
}

describe("useResultPreview", () => {
  it("counts a pick as pending until it is answered, also when the session shows it before", async () => {
    const { session, send, pending, setCorrection } = preview();
    let answer = (_: boolean) => {};
    send.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    setCorrection(true);
    session.preview = "parametric";
    await nextTick();
    expect(pending.value).toBe(true);

    answer(true);
    await flushPromises();
    expect(pending.value).toBe(false);
  });

  it("shows what still plays when the server refuses a preview", async () => {
    const { send, correctionOn, pending, setCorrection } = preview();
    send.mockResolvedValue(false);

    setCorrection(true);
    await flushPromises();

    expect(correctionOn.value).toBeNull();
    expect(pending.value).toBe(false);
  });

  it("keeps this device's pick while the events of its older picks arrive", async () => {
    const { session, send, correctionOn, setCorrection } = preview();
    send.mockReturnValue(new Promise(() => {}));
    setCorrection(true);
    setCorrection(false);

    session.preview = "parametric";
    await nextTick();

    expect(correctionOn.value).toBe(false);
  });

  it("shows what plays once every pick is answered, also when the server ran them out of order", async () => {
    const { session, pending, correctionOn, setCorrection } =
      preview("parametric");
    setCorrection(false);
    setCorrection(true);

    // On ran first and changed nothing, Off ran last
    session.preview = "off";
    await flushPromises();

    expect(pending.value).toBe(false);
    expect(correctionOn.value).toBe(false);
  });

  it("follows a preview another device started", async () => {
    const { session, send, variant, correctionOn } = preview();

    session.preview = "bass_timing";
    await nextTick();

    expect(variant.value).toBe("bass_timing");
    expect(correctionOn.value).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it("previews a version picked while nothing plays, so music that starts plays it", async () => {
    const { send, pickVariant } = preview();

    pickVariant("detailed");

    expect(send).toHaveBeenCalledWith("detailed");
  });

  it("takes the session's selection while the correction is off", async () => {
    const { session, variant, pickVariant } = preview("off");
    pickVariant("detailed");

    session.result.selected = "full_timing";
    await nextTick();

    expect(variant.value).toBe("full_timing");
  });

  it("sends a version picked while the player is grouped only once it plays alone", async () => {
    const { session, send, variant, pending, pickVariant } = preview();
    session.error = "grouped_player";
    await nextTick();

    pickVariant("detailed");
    pickVariant("full_timing");
    expect(send).not.toHaveBeenCalled();
    expect(pending.value).toBe(false);
    expect(variant.value).toBe("full_timing");

    session.error = null;
    await nextTick();
    expect(send.mock.calls).toEqual([["full_timing"]]);
  });

  it("starts nothing when a player leaves its group without a new pick", async () => {
    const { session, send } = preview();
    session.error = "grouped_player";
    await nextTick();

    session.error = null;
    await nextTick();

    expect(send).not.toHaveBeenCalled();
  });
});
