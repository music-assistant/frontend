import { ref, watch } from "vue";
import { toast } from "vue-sonner";
import { commandErrorMessage } from "@/helpers/room_correction";
import { takesCalibration } from "@/helpers/room_correction_measuring";
import { decodeTextFile } from "@/helpers/text_file";
import { $t } from "@/plugins/i18n";
import { serverClient } from "./serverClient";
import type { RoomCorrectionCalibration, RoomCorrectionSession } from "./types";
import type { SessionRun } from "./useRoomCorrectionSession";

// followed by the name of the microphone the file was used with
const LAST_CALIBRATION_KEY = "room_correction_calibration:";
// the server refuses a longer file
const MAX_FILE_CHARS = 1_000_000;
// the user's picks on their way to the server, which the last calibration never overrides
let picksPending = 0;

/** The microphone calibration files on the server and the one a session measures with. */
export function useCalibrations(
  session: () => RoomCorrectionSession,
  run: SessionRun,
) {
  const calibrations = ref<RoomCorrectionCalibration[]>([]);
  // also after a failed load, so that a calibration the session has can be taken away
  const loaded = ref(false);
  const adding = ref(false);
  const picking = ref(false);

  const sessionId = () => session().session_id;

  async function load() {
    try {
      calibrations.value = await serverClient.listCalibrations();
    } catch (err) {
      toast.error(commandErrorMessage(err));
    } finally {
      loaded.value = true;
    }
  }

  async function pick(calibrationId: string | null) {
    if (!(await apply(calibrationId))) return false;
    toast.success(
      calibrationId
        ? $t("room_correction.calibration.picked")
        : $t("room_correction.calibration.picked_none"),
    );
    return true;
  }

  async function apply(calibrationId: string | null) {
    picksPending++;
    picking.value = true;
    const picked = await run(() =>
      serverClient.setCalibration(sessionId(), calibrationId),
    );
    picking.value = false;
    picksPending--;
    return picked;
  }

  async function add(file: File) {
    if (file.size > MAX_FILE_CHARS) {
      toast.error($t("room_correction.calibration.too_large"));
      return;
    }
    adding.value = true;
    picksPending++;
    // the session stays busy until the file is applied, since measuring would refuse the change
    await run(async () => {
      const stored = await serverClient.addCalibration(
        file.name,
        decodeTextFile(await file.arrayBuffer()),
      );
      await load();
      await serverClient.setCalibration(sessionId(), stored.calibration_id);
      toast.success($t("room_correction.calibration.added"));
    });
    adding.value = false;
    picksPending--;
  }

  async function remove(calibrationId: string) {
    const removed = await run(() =>
      serverClient.removeCalibration(calibrationId),
    );
    if (!removed) return false;
    toast.success($t("room_correction.calibration.deleted"));
    if (session().calibration?.calibration_id === calibrationId) {
      await apply(null);
    }
    await load();
    return true;
  }

  return { calibrations, loaded, adding, picking, load, pick, add, remove };
}

/** Keeps a session's calibration to the microphone it was picked for: another one gets the file last used with it, or none. */
export function useMicCalibration(
  session: () => RoomCorrectionSession | null,
  run: SessionRun,
  // whether this page records the session, so that its computer's microphones are known here
  records: () => boolean,
) {
  // the microphone the session's choice belongs to, null for the next one that connects
  let chosenFor: string | null | undefined;

  watch(
    [
      () => session()?.session_id,
      () => session()?.calibration?.calibration_id ?? null,
      () => connectedMic(session()),
      () => {
        const current = session();
        return !!current && takesCalibration(current);
      },
    ],
    ([id, choice, mic, takes], [lastId, lastChoice]) => {
      const current = session();
      if (!current) return;
      if (id !== lastId) {
        // of an opened session only the microphone it shows is known
        chosenFor = current.capture?.model ?? (choice ? null : undefined);
      } else if (choice !== lastChoice) chosenFor = null;
      if (mic === null) return;
      if (chosenFor === null) {
        chosenFor = mic;
        if (records()) storeLast(mic, choice);
      } else if (chosenFor !== mic && takes) {
        chosenFor = mic;
        void replaceFor(mic, current);
      }
    },
    { immediate: true },
  );

  async function replaceFor(mic: string, before: RoomCorrectionSession) {
    const id = before.session_id;
    const old = before.calibration?.calibration_id ?? null;
    const desktop = before.capture?.platform === "desktop";
    if (desktop && !records()) return;
    // a phone records with its own microphone, which no file describes
    const last = desktop ? readLast(mic) : null;
    if (last === old) return;
    await run(
      async () => {
        const stored = last ? await serverClient.listCalibrations() : [];
        const now = session();
        // a pick made meanwhile, here or on another device, stays
        if (
          picksPending ||
          now?.session_id !== id ||
          (now.calibration?.calibration_id ?? null) !== old ||
          connectedMic(now) !== mic
        ) {
          return;
        }
        const next = stored.some((item) => item.calibration_id === last)
          ? last
          : null;
        if (next !== old) await serverClient.setCalibration(id, next);
      },
      { markBusy: false },
    );
  }
}

function connectedMic(session: RoomCorrectionSession | null): string | null {
  return session?.capture?.connected ? session.capture.model : null;
}

function readLast(mic: string): string | null {
  try {
    return localStorage.getItem(LAST_CALIBRATION_KEY + mic);
  } catch {
    return null;
  }
}

function storeLast(mic: string, calibrationId: string | null) {
  const key = LAST_CALIBRATION_KEY + mic;
  try {
    if (calibrationId) localStorage.setItem(key, calibrationId);
    else localStorage.removeItem(key);
  } catch {
    // the pick is still used for this session
  }
}
