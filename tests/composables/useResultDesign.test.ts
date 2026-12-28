import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import { useResultDesign } from "@/composables/room-correction/useResultDesign";
import { flushPromises } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

const { client } = vi.hoisted(() => ({
  client: { design: vi.fn(), preview: vi.fn() },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));

const run: SessionRun = async (action) => {
  await action();
  return true;
};

const designed = (sound: object) =>
  roomCorrectionSession({
    state: "result",
    result: roomCorrectionResult({
      design: {
        sound: { preset: "neutral", bass_db: 0, treble_db: 0, ...sound },
        options: {},
      },
    }),
  });

describe("useResultDesign", () => {
  it("sends the whole sound, and the changes made during a design together once it is done", async () => {
    const { designing, design } = useResultDesign(() => designed({}), run);
    let answer!: () => void;
    client.design.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = () => resolve(designed({ preset: "warm" }));
        }),
    );
    client.design.mockResolvedValue(designed({ preset: "warm", bass_db: 3 }));

    const first = design({ preset: "warm" }, null);
    void design({ bass_db: 1.5 }, null);
    void design({ bass_db: 3 }, { dip_lift: true });
    await flushPromises();
    expect(designing.value).toBe(true);
    answer();
    await first;

    expect(client.design.mock.calls).toEqual([
      ["session-1", { preset: "warm", bass_db: 0, treble_db: 0 }, null],
      [
        "session-1",
        { preset: "warm", bass_db: 3, treble_db: 0 },
        { dip_lift: true },
      ],
    ]);
    expect(designing.value).toBe(false);
  });

  it("leaves the sound out of a change of the options alone", async () => {
    client.design.mockReset();
    client.design.mockResolvedValue(designed({}));
    const { design } = useResultDesign(() => designed({ bass_db: 3 }), run);

    await design(null, { ringing_correction: false });

    expect(client.design).toHaveBeenCalledWith("session-1", null, {
      ringing_correction: false,
    });
  });
});
