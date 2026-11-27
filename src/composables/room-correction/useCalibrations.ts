import { ref } from "vue";
import { toast } from "vue-sonner";
import { commandErrorMessage } from "@/helpers/room_correction";
import { decodeTextFile } from "@/helpers/text_file";
import { $t } from "@/plugins/i18n";
import { serverClient } from "./serverClient";
import type { RoomCorrectionCalibration, RoomCorrectionSession } from "./types";
import type { SessionRun } from "./useRoomCorrectionSession";

const LAST_CALIBRATION_KEY = "room_correction_calibration";
// the server refuses a longer file
const MAX_FILE_CHARS = 1_000_000;
// counts the user's picks, which the automatic pick of the last calibration never overrides
let picks = 0;

/** The microphone calibration files on the server and the one a session measures with. */
export function useCalibrations(
  session: () => RoomCorrectionSession,
  run: SessionRun,
) {
  const calibrations = ref<RoomCorrectionCalibration[]>([]);
  const adding = ref(false);
  const picking = ref(false);

  const sessionId = () => session().session_id;
  // the file describes a measurement microphone, so a phone's picks are not kept for the next session
  const remember = (calibrationId: string | null) => {
    const capture = session().capture;
    if (!capture?.connected || capture.platform === "desktop") {
      storeLast(calibrationId);
    }
  };

  async function load() {
    try {
      calibrations.value = await serverClient.listCalibrations();
    } catch (err) {
      toast.error(commandErrorMessage(err));
    }
  }

  async function pick(calibrationId: string | null) {
    picks++;
    picking.value = true;
    const picked = await run(() =>
      serverClient.setCalibration(sessionId(), calibrationId),
    );
    picking.value = false;
    if (picked) remember(calibrationId);
    return picked;
  }

  async function add(file: File) {
    if (file.size > MAX_FILE_CHARS) {
      toast.error($t("room_correction.calibration.too_large"));
      return;
    }
    adding.value = true;
    picks++;
    // the session stays busy until the file is applied, since measuring would refuse the change
    await run(async () => {
      const stored = await serverClient.addCalibration(
        file.name,
        decodeTextFile(await file.arrayBuffer()),
      );
      await load();
      await serverClient.setCalibration(sessionId(), stored.calibration_id);
      remember(stored.calibration_id);
      toast.success($t("room_correction.calibration.added"));
    });
    adding.value = false;
  }

  async function remove(calibrationId: string) {
    const removed = await run(() =>
      serverClient.removeCalibration(calibrationId),
    );
    if (!removed) return;
    toast.success($t("room_correction.calibration.deleted"));
    if (session().calibration?.calibration_id === calibrationId) {
      await pick(null);
    }
    await load();
  }

  return { calibrations, adding, picking, load, pick, add, remove };
}

/** Gives a new session the calibration the last measurement used, when the server still has it. */
export async function pickLastCalibration(
  sessionId: () => string,
  run: SessionRun,
) {
  const last = readLast();
  if (!last) return;
  const id = sessionId();
  const seen = picks;
  await run(
    async () => {
      const stored = await serverClient.listCalibrations();
      if (sessionId() !== id || picks !== seen) return;
      if (stored.some((item) => item.calibration_id === last)) {
        await serverClient.setCalibration(id, last);
      }
    },
    { markBusy: false },
  );
}

function readLast(): string | null {
  try {
    return localStorage.getItem(LAST_CALIBRATION_KEY);
  } catch {
    return null;
  }
}

function storeLast(calibrationId: string | null) {
  try {
    if (calibrationId)
      localStorage.setItem(LAST_CALIBRATION_KEY, calibrationId);
    else localStorage.removeItem(LAST_CALIBRATION_KEY);
  } catch {
    // the pick is still used for this session
  }
}
