import {
  useCalibrations,
  useMicCalibration,
} from "@/composables/room-correction/useCalibrations";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, shallowRef, type EffectScope } from "vue";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const { client, toastError, toastSuccess } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  client: {
    listCalibrations: vi.fn(),
    addCalibration: vi.fn(),
    removeCalibration: vi.fn(),
    setCalibration: vi.fn(),
  },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
vi.mock("vue-sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}));

const run: SessionRun = async (action) => {
  await action();
  return true;
};
const CALIBRATION = {
  calibration_id: "cal-1",
  name: "35U680 30deg.txt",
};

beforeEach(() => {
  vi.clearAllMocks();
  client.listCalibrations.mockResolvedValue([CALIBRATION]);
  client.setCalibration.mockResolvedValue(roomCorrectionSession());
});
afterEach(() => localStorage.clear());

describe("useCalibrations", () => {
  it("adds a file and picks it for the session", async () => {
    client.addCalibration.mockResolvedValue(CALIBRATION);
    const { add, calibrations } = useCalibrations(
      () => roomCorrectionSession(),
      run,
    );

    await add(new File(["20 0.1\n"], "35U680 30deg.txt"));

    expect(client.addCalibration).toHaveBeenCalledWith(
      "35U680 30deg.txt",
      "20 0.1\n",
    );
    expect(client.setCalibration).toHaveBeenCalledWith("session-1", "cal-1");
    expect(calibrations.value).toEqual([CALIBRATION]);
  });

  it("keeps the session busy until an added file is applied", async () => {
    client.addCalibration.mockResolvedValue(CALIBRATION);
    let applied!: () => void;
    client.setCalibration.mockReturnValue(
      new Promise<void>((resolve) => (applied = resolve)),
    );
    let busy = false;
    const tracking: SessionRun = async (action) => {
      busy = true;
      try {
        await action();
        return true;
      } finally {
        busy = false;
      }
    };
    const { add } = useCalibrations(() => roomCorrectionSession(), tracking);

    const adding = add(new File(["20 0.1\n"], "35U680 30deg.txt"));
    await vi.waitFor(() => expect(client.setCalibration).toHaveBeenCalled());
    expect(busy).toBe(true);
    applied();
    await adding;

    expect(busy).toBe(false);
  });

  it("refuses a file the server would refuse for its size, without reading it", async () => {
    const { add } = useCalibrations(() => roomCorrectionSession(), run);
    const file = new File(["x".repeat(1_000_001)], "huge.txt");
    const read = vi.spyOn(file, "arrayBuffer");

    await add(file);

    expect(read).not.toHaveBeenCalled();
    expect(client.addCalibration).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(
      "This file is too large to be a calibration file.",
    );
  });

  it("measures without a calibration once the picked one is removed", async () => {
    const { remove } = useCalibrations(
      () => roomCorrectionSession({ calibration: CALIBRATION }),
      run,
    );

    await remove("cal-1");

    expect(client.removeCalibration).toHaveBeenCalledWith("cal-1");
    expect(client.setCalibration).toHaveBeenCalledWith("session-1", null);
    expect(toastSuccess.mock.calls).toEqual([["Calibration file deleted"]]);
  });

  it("confirms the picked file, and picking none", async () => {
    const { pick } = useCalibrations(() => roomCorrectionSession(), run);

    await pick("cal-1");
    await pick(null);

    expect(toastSuccess.mock.calls).toEqual([
      ["Calibration file selected"],
      ["Measuring without a calibration"],
    ]);
  });

  it("confirms nothing when the server refused the pick", async () => {
    const { pick } = useCalibrations(
      () => roomCorrectionSession(),
      async () => false,
    );

    expect(await pick(null)).toBe(false);
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});

describe("useMicCalibration", () => {
  const OTHER = { calibration_id: "cal-2", name: "other.txt" };
  const UMIK = "UMIK-1";
  const BUILT_IN = "Built-in microphone";
  const session = shallowRef<RoomCorrectionSession | null>(null);
  let scope: EffectScope;
  let recordsHere: boolean;

  const update = async (changes: Partial<RoomCorrectionSession>) => {
    session.value = { ...session.value!, ...changes };
    await flushPromises();
  };
  const connect = (
    model: string,
    platform: "desktop" | "android" = "desktop",
  ) =>
    update({
      state: "ready",
      capture: { connected: true, platform, model, level_dbfs: null },
    });
  const disconnect = () =>
    update({
      state: "waiting_for_mic",
      capture: { ...session.value!.capture!, connected: false },
    });
  const start = (overrides: Partial<RoomCorrectionSession> = {}) => {
    session.value = roomCorrectionSession({
      state: "waiting_for_mic",
      ...overrides,
    });
    scope = effectScope();
    scope.run(() =>
      useMicCalibration(
        () => session.value,
        run,
        () => recordsHere,
      ),
    );
  };
  // a measurement with this microphone and file before
  const measured = async (model: string, calibration = CALIBRATION) => {
    start({ calibration });
    await connect(model);
    scope.stop();
  };

  beforeEach(() => {
    recordsHere = true;
    client.listCalibrations.mockResolvedValue([CALIBRATION, OTHER]);
    client.setCalibration.mockImplementation(
      async (_id: string, calibrationId: string | null) => {
        const calibration =
          [CALIBRATION, OTHER].find(
            (item) => item.calibration_id === calibrationId,
          ) ?? null;
        session.value = { ...session.value!, calibration };
      },
    );
  });
  afterEach(() => scope.stop());

  it("gives a microphone the file last used with it, and no other one", async () => {
    await measured(UMIK);

    start();
    await connect(BUILT_IN);
    expect(client.setCalibration).not.toHaveBeenCalled();
    scope.stop();

    start();
    await connect(UMIK);
    expect(session.value?.calibration).toEqual(CALIBRATION);
  });

  it("applies no file remembered without its microphone", async () => {
    localStorage.setItem("room_correction_calibration", "cal-1");
    start();

    await connect(UMIK);

    expect(client.setCalibration).not.toHaveBeenCalled();
  });

  it("drops the file for another microphone and brings it back with its own", async () => {
    start();
    await connect(UMIK);
    await update({ calibration: CALIBRATION });

    await disconnect();
    await connect(BUILT_IN);
    expect(session.value?.calibration).toBeNull();
    await update({ calibration: OTHER });

    await disconnect();
    await connect(UMIK);
    expect(session.value?.calibration).toEqual(CALIBRATION);

    await disconnect();
    await connect(BUILT_IN);
    expect(session.value?.calibration).toEqual(OTHER);
  });

  it("keeps the file of a microphone that connects again", async () => {
    start();
    await connect(UMIK);
    await update({ calibration: CALIBRATION });

    await disconnect();
    await connect(UMIK);

    expect(client.setCalibration).not.toHaveBeenCalled();
  });

  it("keeps a file picked before the microphone connects", async () => {
    await measured(BUILT_IN, OTHER);
    start();
    await connect(UMIK);
    await disconnect();

    await update({ calibration: CALIBRATION });
    await connect(BUILT_IN);

    expect(client.setCalibration).not.toHaveBeenCalled();
  });

  it("drops the file when a phone takes over the recording", async () => {
    start();
    await connect(UMIK);
    await update({ calibration: CALIBRATION });
    recordsHere = false;

    await connect("Pixel 8", "android");

    expect(client.setCalibration.mock.calls).toEqual([["session-1", null]]);
  });

  it("leaves the file to the page that records", async () => {
    await measured(UMIK);
    recordsHere = false;
    start();

    await connect(UMIK);

    expect(client.setCalibration).not.toHaveBeenCalled();
  });

  it("does not pick a file the server no longer has", async () => {
    await measured(UMIK);
    client.listCalibrations.mockResolvedValue([OTHER]);
    start();

    await connect(UMIK);

    expect(client.setCalibration).not.toHaveBeenCalled();
  });

  describe("while the list loads", () => {
    let finish: (list: (typeof CALIBRATION)[]) => void;
    beforeEach(async () => {
      await measured(UMIK);
      client.listCalibrations.mockReturnValue(
        new Promise((resolve) => (finish = resolve)),
      );
      start();
      await connect(UMIK);
      expect(client.listCalibrations).toHaveBeenCalledOnce();
    });
    const load = async () => {
      finish([CALIBRATION, OTHER]);
      await flushPromises();
    };

    it("keeps a file another device picks", async () => {
      await update({ calibration: OTHER });
      await load();

      expect(client.setCalibration).not.toHaveBeenCalled();
      expect(session.value?.calibration).toEqual(OTHER);
    });

    it("keeps a pick that is still on its way", async () => {
      let answer!: () => void;
      client.setCalibration.mockReturnValue(
        new Promise<void>((resolve) => (answer = resolve)),
      );
      const { pick } = useCalibrations(() => session.value!, run);
      const picked = pick("cal-2");
      await load();
      answer();
      await picked;

      expect(client.setCalibration.mock.calls).toEqual([
        ["session-1", "cal-2"],
      ]);
    });

    it("picks nothing for a session that ended", async () => {
      session.value = null;
      await load();

      expect(client.setCalibration).not.toHaveBeenCalled();
    });
  });
});
