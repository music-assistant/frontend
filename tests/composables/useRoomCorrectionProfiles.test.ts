import type {
  RoomCorrectionProfile,
  RoomCorrectionSetting,
} from "@/composables/room-correction/types";
import { useRoomCorrectionProfiles } from "@/composables/room-correction/useRoomCorrectionProfiles";
import { flushPromises } from "@vue/test-utils";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { ref } from "vue";
import { withSetup } from "./withSetup";

const { client, listeners, profileListeners, apiMock } = vi.hoisted(() => {
  const listeners: ((setting: RoomCorrectionSetting) => void)[] = [];
  const profileListeners: ((
    ownerId: string,
    profiles: RoomCorrectionProfile[],
  ) => void)[] = [];
  return {
    listeners,
    profileListeners,
    apiMock: { state: { value: "initialized" } },
    client: {
      listProfiles: vi.fn(),
      getRoomCorrection: vi.fn(),
      setRoomCorrection: vi.fn(),
      renameProfile: vi.fn(),
      deleteProfile: vi.fn(),
      downloadProfileFile: vi.fn(),
      downloadRecordings: vi.fn(),
      subscribeProfiles: vi.fn(
        (
          callback: (
            ownerId: string,
            profiles: RoomCorrectionProfile[],
          ) => void,
        ) => {
          profileListeners.push(callback);
          return () => {};
        },
      ),
      subscribeRoomCorrection: vi.fn(
        (callback: (setting: RoomCorrectionSetting) => void) => {
          listeners.push(callback);
          return () => {};
        },
      ),
    },
  };
});

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
vi.mock("@/plugins/api", async () => {
  const { reactive } = await import("vue");
  const { ConnectionState } =
    await vi.importActual<typeof import("@/plugins/api")>("@/plugins/api");
  apiMock.state = reactive({ value: ConnectionState.INITIALIZED });
  return { api: apiMock, default: apiMock, ConnectionState };
});
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, list?: unknown) =>
    Array.isArray(list) ? [key, ...list].join(" ") : key,
  i18n: { global: { te: () => true } },
}));
const { toastError, toastSuccess, toastLoading } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastLoading: vi.fn(),
}));
vi.mock("vue-sonner", () => ({
  toast: {
    error: toastError,
    success: toastSuccess,
    loading: toastLoading,
  },
}));

/** Catches the downloads of a test instead of running them, and lists their file names. */
function savedFileNames() {
  const names: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  return names;
}

const profile = (profileId: string) =>
  ({ profile_id: profileId, name: profileId }) as RoomCorrectionProfile;

const setting = (
  enabled: boolean,
  profileId: string | null,
  playerId = "player-1",
): RoomCorrectionSetting => ({
  player_id: playerId,
  enabled,
  profile_id: profileId,
});

function mountProfiles() {
  const { result: profiles, wrapper } = withSetup(() =>
    useRoomCorrectionProfiles(() => "player-1"),
  );
  return { profiles, wrapper };
}

describe("useRoomCorrectionProfiles", () => {
  it("follows the setting of the player that owns the profiles only", async () => {
    listeners.length = 0;
    client.listProfiles.mockResolvedValue([profile("sofa")]);
    // the server answers for the protocol parent of the player asked for
    client.getRoomCorrection.mockResolvedValue(
      setting(false, "sofa", "parent"),
    );
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();

    listeners.forEach((listener) => listener(setting(true, "sofa", "other")));
    expect(profiles.activeProfile.value).toBeUndefined();
    listeners.forEach((listener) => listener(setting(true, "sofa", "parent")));
    expect(profiles.activeProfile.value?.profile_id).toBe("sofa");
    wrapper.unmount();
  });

  it("names no profile as playing while the player cannot play it", async () => {
    listeners.length = 0;
    client.listProfiles.mockResolvedValue([profile("sofa")]);
    client.getRoomCorrection.mockResolvedValue({
      ...setting(true, "sofa"),
      unavailable_reason: "multi_channel_output",
    });
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();
    expect(profiles.status.value).toBe("room_correction.profiles.not_active");

    listeners.forEach((listener) => listener(setting(true, "sofa")));
    expect(profiles.status.value).toBe("sofa");
    wrapper.unmount();
  });

  it("follows the profiles of the player that owns them", async () => {
    profileListeners.length = 0;
    client.listProfiles.mockResolvedValue([profile("sofa")]);
    client.getRoomCorrection.mockResolvedValue(
      setting(false, "sofa", "parent"),
    );
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();

    profileListeners.forEach((listener) => listener("player-1", []));
    expect(profiles.profiles.value).toHaveLength(1);
    profileListeners.forEach((listener) =>
      listener("parent", [profile("renamed")]),
    );
    expect(profiles.profiles.value[0].profile_id).toBe("renamed");
    wrapper.unmount();
  });

  it("switches off without naming a profile", async () => {
    client.listProfiles.mockResolvedValue([profile("sofa")]);
    client.getRoomCorrection.mockResolvedValue(setting(true, "sofa"));
    client.setRoomCorrection.mockResolvedValue(setting(false, "sofa"));
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();
    toastSuccess.mockClear();

    await profiles.choose(null);

    expect(client.setRoomCorrection).toHaveBeenCalledWith(
      "player-1",
      false,
      null,
    );
    expect(profiles.activeProfile.value).toBeUndefined();
    expect(toastSuccess).toHaveBeenCalledExactlyOnceWith(
      "room_correction.profiles.switched_off",
    );
    wrapper.unmount();
  });

  it("keeps and confirms the newest choice when an older one answers last", async () => {
    client.listProfiles.mockResolvedValue([profile("a"), profile("b")]);
    client.getRoomCorrection.mockResolvedValue(setting(false, "a"));
    const answers: ((value: RoomCorrectionSetting) => void)[] = [];
    client.setRoomCorrection.mockImplementation(
      () => new Promise((resolve) => answers.push(resolve)),
    );
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();
    toastSuccess.mockClear();

    void profiles.choose("a");
    void profiles.choose("b");
    answers[1](setting(true, "b"));
    answers[0](setting(true, "a"));
    await flushPromises();

    expect(profiles.activeProfile.value?.profile_id).toBe("b");
    expect(toastSuccess).toHaveBeenCalledExactlyOnceWith(
      "room_correction.profiles.switched_on b",
    );
    wrapper.unmount();
  });

  it("reports a choice that failed once and keeps what plays", async () => {
    client.listProfiles.mockResolvedValue([profile("a"), profile("b")]);
    client.getRoomCorrection.mockResolvedValue(setting(true, "a"));
    client.setRoomCorrection.mockRejectedValue(new Error("Disk is full"));
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();
    toastError.mockClear();
    toastSuccess.mockClear();

    await profiles.choose("b");

    expect(toastError).toHaveBeenCalledOnce();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(profiles.activeProfile.value?.profile_id).toBe("a");
    wrapper.unmount();
  });

  it("tells whether a rename worked and reports it once", async () => {
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();
    toastError.mockClear();
    toastSuccess.mockClear();

    client.renameProfile.mockRejectedValueOnce(new Error("Disk is full"));
    expect(await profiles.rename("a", "Desk")).toBe(false);
    expect(toastError).toHaveBeenCalledOnce();
    expect(toastSuccess).not.toHaveBeenCalled();

    client.renameProfile.mockResolvedValueOnce(profile("a"));
    expect(await profiles.rename("a", "Desk")).toBe(true);
    expect(toastError).toHaveBeenCalledOnce();
    expect(toastSuccess).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it("reports a delete that failed once and keeps the profile", async () => {
    client.listProfiles.mockResolvedValue([profile("a")]);
    client.deleteProfile.mockRejectedValue(new Error("Disk is full"));
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();
    toastError.mockClear();
    toastSuccess.mockClear();

    await profiles.remove("a");

    expect(toastError).toHaveBeenCalledOnce();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(profiles.profiles.value).toHaveLength(1);
    wrapper.unmount();
  });

  it("keeps the setting of an event over the older answer of a switch", async () => {
    listeners.length = 0;
    client.listProfiles.mockResolvedValue([profile("a"), profile("b")]);
    client.getRoomCorrection.mockResolvedValue(setting(false, "a"));
    let answer!: (value: RoomCorrectionSetting) => void;
    client.setRoomCorrection.mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();

    const choosing = profiles.choose("a");
    // another device picked b after the server took this device's a
    listeners.forEach((listener) => listener(setting(true, "b")));
    answer(setting(true, "a"));
    await choosing;

    expect(profiles.activeProfile.value?.profile_id).toBe("b");
    wrapper.unmount();
  });

  it("keeps the events that arrive while the profiles load over the older answers", async () => {
    listeners.length = 0;
    profileListeners.length = 0;
    let answerProfiles!: (value: RoomCorrectionProfile[]) => void;
    let answerSetting!: (value: RoomCorrectionSetting) => void;
    client.listProfiles.mockReturnValue(
      new Promise((resolve) => (answerProfiles = resolve)),
    );
    client.getRoomCorrection.mockReturnValue(
      new Promise((resolve) => (answerSetting = resolve)),
    );
    const { profiles, wrapper } = mountProfiles();

    profileListeners.forEach((listener) =>
      listener("player-1", [profile("a"), profile("b")]),
    );
    listeners.forEach((listener) => listener(setting(true, "b")));
    answerProfiles([profile("a")]);
    answerSetting(setting(false, "a"));
    await flushPromises();

    expect(profiles.profiles.value).toHaveLength(2);
    expect(profiles.activeProfile.value?.profile_id).toBe("b");
    wrapper.unmount();
  });

  it("loads again once the connection is back", async () => {
    client.listProfiles.mockRejectedValueOnce(new Error("Disconnected"));
    client.getRoomCorrection.mockResolvedValue(setting(false, null));
    const { profiles, wrapper } = mountProfiles();
    await flushPromises();
    expect(profiles.failed.value).toBe(true);

    client.listProfiles.mockResolvedValue([profile("sofa")]);
    apiMock.state.value = "reconnecting";
    await flushPromises();
    apiMock.state.value = "initialized";
    await flushPromises();

    expect(profiles.loaded.value).toBe(true);
    expect(profiles.profiles.value).toHaveLength(1);
    wrapper.unmount();
  });

  it("loads nothing until there is a player to load for", async () => {
    client.listProfiles.mockClear().mockResolvedValue([profile("sofa")]);
    client.getRoomCorrection.mockResolvedValue(setting(true, "sofa"));
    const player = ref<string | null>(null);
    const { result, wrapper } = withSetup(() =>
      useRoomCorrectionProfiles(() => player.value),
    );
    await flushPromises();
    apiMock.state.value = "reconnecting";
    await flushPromises();
    apiMock.state.value = "initialized";
    await flushPromises();
    expect(client.listProfiles).not.toHaveBeenCalled();

    player.value = "player-1";
    await flushPromises();
    expect(client.listProfiles).toHaveBeenCalledWith("player-1");
    expect(result.status.value).toBe("sofa");
    wrapper.unmount();
  });

  it("starts no second download of the recordings while one runs", () => {
    client.downloadRecordings.mockReturnValue(new Promise(() => {}));
    const { profiles, wrapper } = mountProfiles();

    void profiles.downloadRecordings(profile("sofa"));
    void profiles.downloadRecordings(profile("sofa"));

    expect(client.downloadRecordings).toHaveBeenCalledOnce();

    void profiles.downloadRecordings({
      ...profile("desk"),
      session_id: "session-2",
    });
    expect(client.downloadRecordings).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it("saves the downloaded recordings under a safe name and says so", async () => {
    client.downloadRecordings.mockResolvedValue(new Blob(["zip"]));
    const names = savedFileNames();
    toastLoading.mockReturnValue("progress");
    const { profiles, wrapper } = mountProfiles();
    toastSuccess.mockClear();

    await profiles.downloadRecordings({ ...profile("sofa"), name: "Sofa/Bed" });

    expect(names).toEqual(["Sofa-Bed-recordings.zip"]);
    expect(toastSuccess).toHaveBeenCalledExactlyOnceWith(
      "room_correction.profiles.exported",
      { id: "progress" },
    );
    wrapper.unmount();
  });

  it("tells once that a download of the recordings failed, and lets the user retry", async () => {
    client.downloadRecordings.mockRejectedValueOnce(new Error("404"));
    client.downloadRecordings.mockResolvedValueOnce(new Blob(["zip"]));
    const names = savedFileNames();
    toastLoading.mockReturnValue("progress");
    const { profiles, wrapper } = mountProfiles();
    toastError.mockClear();
    toastSuccess.mockClear();

    await profiles.downloadRecordings(profile("sofa"));
    expect(toastError).toHaveBeenCalledExactlyOnceWith(
      "room_correction.profiles.download_failed",
      { id: "progress" },
    );
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(names).toEqual([]);

    await profiles.downloadRecordings(profile("sofa"));
    expect(names).toEqual(["sofa-recordings.zip"]);
    expect(toastSuccess).toHaveBeenCalledOnce();
    expect(toastError).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it("downloads through a link with a safe name", async () => {
    client.downloadProfileFile.mockResolvedValue(new Blob(["wav"]));
    const names = savedFileNames();
    const { profiles, wrapper } = mountProfiles();
    toastSuccess.mockClear();

    await profiles.downloadProfileFile(
      { ...profile("sofa"), name: "Sofa/Bed" },
      "correction.wav",
    );

    expect(names).toEqual(["Sofa-Bed-correction.wav"]);
    expect(toastSuccess).toHaveBeenCalledExactlyOnceWith(
      "room_correction.profiles.exported",
    );
    wrapper.unmount();
  });
});
