import {
  pickLastCalibration,
  useCalibrations,
} from "@/composables/room-correction/useCalibrations";
import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const { client, toastError } = vi.hoisted(() => ({
  toastError: vi.fn(),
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
  toast: { error: toastError, success: vi.fn() },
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
  it("adds a file, picks it for the session and remembers it for the next", async () => {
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
    expect(localStorage.getItem("room_correction_calibration")).toBe("cal-1");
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

  it("remembers no pick made while a phone records", async () => {
    const { pick } = useCalibrations(
      () =>
        roomCorrectionSession({
          capture: {
            connected: true,
            platform: "android",
            model: "Pixel 8",
            level_dbfs: null,
          },
        }),
      run,
    );

    await pick("cal-1");

    expect(localStorage.getItem("room_correction_calibration")).toBeNull();
  });

  it("measures without a calibration once the picked one is removed", async () => {
    const { remove } = useCalibrations(
      () => roomCorrectionSession({ calibration: CALIBRATION }),
      run,
    );

    await remove("cal-1");

    expect(client.removeCalibration).toHaveBeenCalledWith("cal-1");
    expect(client.setCalibration).toHaveBeenCalledWith("session-1", null);
  });
});

describe("pickLastCalibration", () => {
  it("picks nothing for a session that ended while the list loaded", async () => {
    localStorage.setItem("room_correction_calibration", "cal-1");
    let current = "session-1";
    client.listCalibrations.mockImplementation(async () => {
      current = "";
      return [CALIBRATION];
    });

    await pickLastCalibration(() => current, run);

    expect(client.setCalibration).not.toHaveBeenCalled();
  });

  it("keeps a calibration the user picked while the list loaded", async () => {
    localStorage.setItem("room_correction_calibration", "cal-1");
    const { pick } = useCalibrations(() => roomCorrectionSession(), run);
    client.listCalibrations.mockImplementation(async () => {
      await pick(null);
      return [CALIBRATION];
    });

    await pickLastCalibration(() => "session-1", run);

    expect(client.setCalibration.mock.calls).toEqual([["session-1", null]]);
  });

  it("does not pick a calibration the server no longer has", async () => {
    localStorage.setItem("room_correction_calibration", "cal-0");

    await pickLastCalibration(() => "session-1", run);

    expect(client.setCalibration).not.toHaveBeenCalled();
  });
});
