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

    const first = design({ preset: "warm" });
    void design({ bass_db: 1.5 });
    void design({ bass_db: 3 });
    await flushPromises();
    expect(designing.value).toBe(true);
    answer();
    await first;

    expect(client.design.mock.calls).toEqual([
      ["session-1", { preset: "warm", bass_db: 0, treble_db: 0 }],
      ["session-1", { preset: "warm", bass_db: 3, treble_db: 0 }],
    ]);
    expect(designing.value).toBe(false);
  });
});
