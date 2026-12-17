import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "vue-sonner";
import { outputProtocol } from "../../tests/fixtures/outputProtocol";
import { player } from "../../tests/fixtures/player";
import { unlockAudioFor } from "./web_player_audio";

const { webPlayerMock } = vi.hoisted(() => ({
  webPlayerMock: {
    player_id: "this_browser",
    tabMode: "sendspin",
    unlockAudio: vi.fn(() => Promise.resolve(true)),
  },
}));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: webPlayerMock,
  isPlaybackMode: (mode: string) => mode === "sendspin",
}));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

vi.mock("vue-sonner", () => ({ toast: { error: vi.fn() } }));

describe("unlockAudioFor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    webPlayerMock.tabMode = "sendspin";
  });

  it("unlocks this tab's audio for the player it plays on", async () => {
    const thisDevice = player({ player_id: "this_browser" });

    await expect(unlockAudioFor(thisDevice)).resolves.toBe(true);

    expect(webPlayerMock.unlockAudio).toHaveBeenCalledOnce();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("unlocks it for a player that streams to this tab", async () => {
    const kitchen = player({
      player_id: "kitchen",
      output_protocols: [
        outputProtocol({ output_protocol_id: "this_browser" }),
      ],
    });

    await expect(unlockAudioFor(kitchen)).resolves.toBe(true);

    expect(webPlayerMock.unlockAudio).toHaveBeenCalledOnce();
  });

  it("tells the user when this tab cannot play audio", async () => {
    webPlayerMock.unlockAudio.mockResolvedValueOnce(false);
    const thisDevice = player({ player_id: "this_browser" });

    await expect(unlockAudioFor(thisDevice)).resolves.toBe(false);

    expect(toast.error).toHaveBeenCalledWith("transfer_queue_no_audio");
  });

  it("leaves the audio alone for another player", async () => {
    await expect(unlockAudioFor(player({ player_id: "attic" }))).resolves.toBe(
      true,
    );

    expect(webPlayerMock.unlockAudio).not.toHaveBeenCalled();
  });

  it("leaves the audio alone when another tab plays for this device", async () => {
    webPlayerMock.tabMode = "controls_only";
    const thisDevice = player({ player_id: "this_browser" });

    await expect(unlockAudioFor(thisDevice)).resolves.toBe(true);

    expect(webPlayerMock.unlockAudio).not.toHaveBeenCalled();
  });
});
