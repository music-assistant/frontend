import { computed, onScopeDispose, ref, watch } from "vue";
import { api, ConnectionState } from "@/plugins/api";
import { toast } from "vue-sonner";
import { commandErrorMessage } from "@/helpers/room_correction";
import { saveFile } from "@/helpers/save_file";
import { $t } from "@/plugins/i18n";
import { serverClient } from "./serverClient";
import type {
  ProfileFile,
  RoomCorrectionProfile,
  RoomCorrectionSetting,
} from "./types";

/** A player's room correction profiles and which one plays, kept up to date with changes from other devices. Loads nothing while there is no player. */
export function useRoomCorrectionProfiles(playerId: () => string | null) {
  const profiles = ref<RoomCorrectionProfile[]>([]);
  const setting = ref<RoomCorrectionSetting | null>(null);
  const loaded = ref(false);
  const failed = ref(false);
  let unsubscribe: (() => void)[] = [];
  let loadRequest = 0;
  let setRequest = 0;
  // count the events, since an answer can be older than one
  let profileEvents = 0;
  let settingEvents = 0;
  // the measurements whose recordings are downloading
  const downloading = new Set<string>();

  // the profile that plays, undefined while room correction is off
  const activeProfile = computed(() =>
    setting.value?.enabled
      ? profiles.value.find(
          (profile) => profile.profile_id === setting.value?.profile_id,
        )
      : undefined,
  );
  const status = computed(() => {
    if (!loaded.value) return "";
    if (activeProfile.value) {
      return setting.value?.unavailable_reason
        ? $t("room_correction.profiles.not_active")
        : activeProfile.value.name;
    }
    return profiles.value.length
      ? $t("off")
      : $t("room_correction.profiles.not_measured");
  });

  async function load() {
    const player = playerId();
    if (player === null) return;
    const request = ++loadRequest;
    const current = () => request === loadRequest;
    const seen = { profiles: profileEvents, setting: settingEvents };
    failed.value = false;
    try {
      await Promise.all([
        serverClient.listProfiles(player).then((list) => {
          if (current() && profileEvents === seen.profiles) {
            profiles.value = list;
          }
        }),
        serverClient.getRoomCorrection(player).then((answer) => {
          if (current() && settingEvents === seen.setting) {
            setting.value = answer;
          }
        }),
      ]);
      if (current()) loaded.value = true;
    } catch {
      if (current()) failed.value = true;
    }
  }

  /** Plays a profile, or turns room correction off with null. */
  async function choose(profileId: string | null) {
    const player = playerId();
    if (player === null) return;
    const picked = profiles.value.find(
      (profile) => profile.profile_id === profileId,
    );
    const request = ++setRequest;
    const seen = settingEvents;
    try {
      const answer = await serverClient.setRoomCorrection(
        player,
        profileId !== null,
        profileId,
      );
      // a newer choice on its way has the last word, also in what the user is told
      if (request !== setRequest) return;
      if (settingEvents === seen) setting.value = answer;
      toast.success(
        picked
          ? $t("room_correction.profiles.switched_on", [picked.name])
          : $t("room_correction.profiles.switched_off"),
      );
    } catch (err) {
      toast.error(commandErrorMessage(err));
    }
  }

  /** Renames a profile and tells whether that worked, a failure is already reported. */
  async function rename(profileId: string, name: string): Promise<boolean> {
    try {
      await serverClient.renameProfile(profileId, name);
      toast.success($t("room_correction.profiles.renamed"));
      return true;
    } catch (err) {
      toast.error(commandErrorMessage(err));
      return false;
    }
  }

  async function remove(profileId: string) {
    try {
      await serverClient.deleteProfile(profileId);
      toast.success($t("room_correction.profiles.deleted"));
    } catch (err) {
      toast.error(commandErrorMessage(err));
    }
  }

  async function downloadProfileFile(
    profile: RoomCorrectionProfile,
    file: ProfileFile,
  ) {
    try {
      saveFile(
        await serverClient.downloadProfileFile(profile.profile_id, file),
        `${profile.name}-${file}`.replace(UNSAFE_FILE_NAME_CHARS, "-"),
      );
      toast.success($t("room_correction.profiles.exported"));
    } catch {
      toast.error($t("room_correction.profiles.export_failed"));
    }
  }

  // a zip of every recording takes a while, and a second one would only start over
  async function downloadRecordings(profile: RoomCorrectionProfile) {
    const { session_id: sessionId } = profile;
    if (downloading.has(sessionId)) return;
    downloading.add(sessionId);
    const progress = toast.loading(
      $t("room_correction.profiles.downloading_recordings"),
    );
    try {
      saveFile(
        await serverClient.downloadRecordings(sessionId),
        `${profile.name}-recordings.zip`.replace(UNSAFE_FILE_NAME_CHARS, "-"),
      );
      toast.success($t("room_correction.profiles.exported"), { id: progress });
    } catch {
      toast.error($t("room_correction.profiles.download_failed"), {
        id: progress,
      });
    } finally {
      downloading.delete(sessionId);
    }
  }

  watch(
    playerId,
    async (player) => {
      for (const stop of unsubscribe) stop();
      unsubscribe = [];
      profiles.value = [];
      setting.value = null;
      loaded.value = false;
      // an answer still on its way belongs to the player before
      loadRequest++;
      if (player === null) return;
      // the events name the player that owns the profiles
      const isOwner = (ownerId: string) =>
        ownerId === (setting.value?.player_id ?? player);
      unsubscribe = [
        serverClient.subscribeProfiles((ownerId, list) => {
          if (!isOwner(ownerId)) return;
          profileEvents++;
          profiles.value = list;
        }),
        serverClient.subscribeRoomCorrection((update) => {
          if (!isOwner(update.player_id)) return;
          settingEvents++;
          setting.value = update;
        }),
      ];
      await load();
    },
    { immediate: true },
  );

  // events sent while the connection was down are lost
  watch(
    () => api.state.value === ConnectionState.INITIALIZED,
    (connected) => {
      if (connected) void load();
    },
  );

  onScopeDispose(() => {
    for (const stop of unsubscribe) stop();
  });

  return {
    profiles,
    setting,
    loaded,
    failed,
    load,
    activeProfile,
    status,
    choose,
    rename,
    remove,
    downloadProfileFile,
    downloadRecordings,
  };
}

const UNSAFE_FILE_NAME_CHARS = /[\\/:*?"<>|]/g;
