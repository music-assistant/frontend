import api from "@/plugins/api";
import authManager from "@/plugins/auth";
import { EventType } from "@/plugins/api/interfaces";
import type {
  BlindAnswer,
  BlindBlock,
  BlindLabel,
  BlindSound,
  ProfileFile,
  RoomCorrectionCalibration,
  RoomCorrectionOptions,
  RoomCorrectionProfile,
  RoomCorrectionSession,
  RoomCorrectionSetting,
  RoomCorrectionSound,
  RoomCorrectionStartOptions,
  RoomCorrectionVariant,
} from "./types";

// Callers show their own text for the failures of these commands.
const OWN_ERRORS = { suppressGlobalError: true };

const sessionCommand = (name: string, args: Record<string, unknown>) =>
  api.sendCommand<RoomCorrectionSession>(
    `room_correction/session/${name}`,
    args,
    OWN_ERRORS,
  );

const blindCommand = (name: string, args: Record<string, unknown>) =>
  api.sendCommand<BlindBlock | null>(
    `room_correction/blind/${name}`,
    args,
    OWN_ERRORS,
  );

export const serverClient = {
  start: (
    playerId: string,
    options: RoomCorrectionStartOptions,
    replace: boolean,
  ) =>
    sessionCommand("start", {
      player_id: playerId,
      mode: options.mode,
      mono: options.mono,
      keep_recordings: options.keepRecordings,
      replace,
    }),
  get: (sessionId: string) => sessionCommand("get", { session_id: sessionId }),
  // the sessions that have not ended or been saved
  list: (playerId: string) =>
    api.sendCommand<RoomCorrectionSession[]>(
      "room_correction/session/list",
      { player_id: playerId },
      OWN_ERRORS,
    ),
  measure: (sessionId: string) =>
    sessionCommand("measure", { session_id: sessionId }),
  startLevel: (sessionId: string) =>
    sessionCommand("level/start", { session_id: sessionId }),
  stopLevel: (sessionId: string) =>
    sessionCommand("level/stop", { session_id: sessionId }),
  continueAnyway: (sessionId: string) =>
    sessionCommand("continue_anyway", { session_id: sessionId }),
  setVolume: (sessionId: string, volume: number) =>
    sessionCommand("set_volume", { session_id: sessionId, volume }),
  skipSpot: (sessionId: string) =>
    sessionCommand("skip_spot", { session_id: sessionId }),
  // the next measure replaces the recording of this kept spot
  measureAgain: (sessionId: string, index: number) =>
    sessionCommand("measure_again", { session_id: sessionId, index }),
  finish: (sessionId: string) =>
    sessionCommand("finish", { session_id: sessionId }),
  // refused once the session holds a result
  cancel: (sessionId: string) =>
    api.sendCommand<void>(
      "room_correction/session/cancel",
      { session_id: sessionId },
      OWN_ERRORS,
    ),
  // ends a session of any state and drops its result
  discard: (sessionId: string) =>
    api.sendCommand<void>(
      "room_correction/session/discard",
      { session_id: sessionId },
      OWN_ERRORS,
    ),
  // null ends the preview
  preview: (sessionId: string, variant: RoomCorrectionVariant | null) =>
    sessionCommand("preview", { session_id: sessionId, variant }),
  // resolves once the selected version is designed, the sound replaces the result's
  design: (
    sessionId: string,
    sound: RoomCorrectionSound | null,
    options: RoomCorrectionOptions | null,
  ) => sessionCommand("design", { session_id: sessionId, sound, options }),
  // ends the session, null lets the server name a new profile or keep an adjusted one's name
  saveProfile: (
    sessionId: string,
    variant: RoomCorrectionVariant,
    name: string | null,
  ) =>
    api.sendCommand<RoomCorrectionProfile>(
      "room_correction/profiles/save",
      { session_id: sessionId, variant, name },
      OWN_ERRORS,
    ),
  // opens a saved profile in a new session at its result
  editProfile: (profileId: string) =>
    api.sendCommand<RoomCorrectionSession>(
      "room_correction/profiles/edit",
      { profile_id: profileId },
      OWN_ERRORS,
    ),
  // each blind command resolves to null once the block is gone
  blindGet: (sessionId: string) =>
    blindCommand("get", { session_id: sessionId }),
  blindStart: (sessionId: string, sounds: [BlindSound, BlindSound]) =>
    blindCommand("start", { session_id: sessionId, sounds }),
  // resolves once the switch to the label is heard
  blindPlay: (sessionId: string, label: BlindLabel) =>
    blindCommand("play", { session_id: sessionId, label }),
  blindAnswer: (sessionId: string, answer: BlindAnswer) =>
    blindCommand("answer", { session_id: sessionId, answer }),
  blindStop: (sessionId: string) =>
    blindCommand("stop", { session_id: sessionId }),
  subscribeBlind: (
    sessionId: string,
    callback: (blind: BlindBlock | null) => void,
  ) =>
    api.subscribe(
      EventType.PROVIDER_EVENT,
      (event: { data: { session_id: string; blind: BlindBlock | null } }) => {
        if (event.data.session_id === sessionId) callback(event.data.blind);
      },
      "room_correction/blind",
    ),
  subscribe: (
    sessionId: string,
    callback: (session: RoomCorrectionSession) => void,
  ) =>
    api.subscribe(
      EventType.ROOM_CORRECTION_SESSION_UPDATED,
      (event: { data: RoomCorrectionSession }) => callback(event.data),
      sessionId,
    ),
  // every session of the player, also ones started later
  subscribePlayer: (
    playerId: string,
    callback: (session: RoomCorrectionSession) => void,
  ) =>
    api.subscribe(
      EventType.ROOM_CORRECTION_SESSION_UPDATED,
      (event: { data: RoomCorrectionSession }) => {
        if (event.data.player_id === playerId) callback(event.data);
      },
    ),
  subscribeCalibrations: (
    callback: (calibrations: RoomCorrectionCalibration[]) => void,
  ) =>
    api.subscribe(
      EventType.ROOM_CORRECTION_CALIBRATIONS_UPDATED,
      (event: { data: RoomCorrectionCalibration[] }) => callback(event.data),
    ),
  listCalibrations: () =>
    api.sendCommand<RoomCorrectionCalibration[]>(
      "room_correction/calibration/list",
      {},
      OWN_ERRORS,
    ),
  addCalibration: (name: string, text: string) =>
    api.sendCommand<RoomCorrectionCalibration>(
      "room_correction/calibration/add",
      { name, text },
      OWN_ERRORS,
    ),
  removeCalibration: (calibrationId: string) =>
    api.sendCommand<void>(
      "room_correction/calibration/remove",
      { calibration_id: calibrationId },
      OWN_ERRORS,
    ),
  // null measures without a calibration
  setCalibration: (sessionId: string, calibrationId: string | null) =>
    sessionCommand("set_calibration", {
      session_id: sessionId,
      calibration_id: calibrationId,
    }),
  // newest first
  listProfiles: (playerId: string) =>
    api.sendCommand<RoomCorrectionProfile[]>(
      "room_correction/profiles/list",
      { player_id: playerId },
      OWN_ERRORS,
    ),
  renameProfile: (profileId: string, name: string) =>
    api.sendCommand<RoomCorrectionProfile>(
      "room_correction/profiles/rename",
      { profile_id: profileId, name },
      OWN_ERRORS,
    ),
  deleteProfile: (profileId: string) =>
    api.sendCommand<void>(
      "room_correction/profiles/delete",
      { profile_id: profileId },
      OWN_ERRORS,
    ),
  downloadProfileFile: (profileId: string, file: ProfileFile) =>
    authenticatedDownload(
      `room_correction/profiles/${encodeURIComponent(profileId)}/${file}`,
    ),
  downloadRecordings: (sessionId: string) =>
    authenticatedDownload(
      `room_correction/sessions/${encodeURIComponent(sessionId)}.zip`,
    ),
  getRoomCorrection: (playerId: string) =>
    api.sendCommand<RoomCorrectionSetting>(
      "room_correction/get",
      { player_id: playerId },
      OWN_ERRORS,
    ),
  // without a profile id the player keeps the one it has
  setRoomCorrection: (
    playerId: string,
    enabled: boolean,
    profileId?: string | null,
  ) =>
    api.sendCommand<RoomCorrectionSetting>(
      "room_correction/set",
      {
        player_id: playerId,
        enabled,
        ...(profileId ? { profile_id: profileId } : {}),
      },
      OWN_ERRORS,
    ),
  // every player's, named by the player that owns the profiles
  subscribeRoomCorrection: (
    callback: (setting: RoomCorrectionSetting) => void,
  ) =>
    api.subscribe(
      EventType.ROOM_CORRECTION_SETTING_UPDATED,
      (event: { data: RoomCorrectionSetting }) => callback(event.data),
    ),
  // named by the player that owns the profiles
  subscribeProfiles: (
    callback: (ownerId: string, profiles: RoomCorrectionProfile[]) => void,
  ) =>
    api.subscribe(
      EventType.ROOM_CORRECTION_PROFILES_UPDATED,
      (event: { object_id: string; data: RoomCorrectionProfile[] }) =>
        callback(event.object_id, event.data),
    ),
};

async function authenticatedDownload(path: string): Promise<Blob> {
  const token = authManager.getToken();
  const response = await fetch(`${api.baseUrl}/${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.blob();
}
