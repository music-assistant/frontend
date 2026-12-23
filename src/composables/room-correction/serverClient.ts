import api from "@/plugins/api";
import authManager from "@/plugins/auth";
import { EventType } from "@/plugins/api/interfaces";
import type {
  ProfileFile,
  RoomCorrectionProfile,
  RoomCorrectionSetting,
} from "./types";

// Callers show their own text for the failures of these commands.
const OWN_ERRORS = { suppressGlobalError: true };

export const serverClient = {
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
