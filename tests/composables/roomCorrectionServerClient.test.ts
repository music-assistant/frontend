import { serverClient } from "@/composables/room-correction/serverClient";
import { afterEach, describe, expect, it, vi } from "vitest";

const sendCommand = vi.hoisted(() => vi.fn());

vi.mock("@/plugins/api", () => ({
  default: { baseUrl: "http://ma.local:8095", sendCommand },
}));
vi.mock("@/plugins/auth", () => ({
  default: { getToken: () => "token-1" },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("serverClient.start", () => {
  it("passes on what the user picked", () => {
    serverClient.start("player-1", { mode: "room", mono: true }, false);

    expect(sendCommand).toHaveBeenCalledExactlyOnceWith(
      "room_correction/session/start",
      { player_id: "player-1", mode: "room", mono: true, replace: false },
      { suppressGlobalError: true },
    );
  });
});

describe("serverClient.downloadProfileFile", () => {
  it("fetches the file from the server with the user's token", async () => {
    const fetch = vi.fn(async () => new Response("wav"));
    vi.stubGlobal("fetch", fetch);

    const file = await serverClient.downloadProfileFile(
      "profile/1",
      "correction.wav",
    );

    expect(await file.text()).toBe("wav");
    expect(fetch).toHaveBeenCalledWith(
      "http://ma.local:8095/room_correction/profiles/profile%2F1/correction.wav",
      { headers: { Authorization: "Bearer token-1" } },
    );
  });

  it("fails on a refused download instead of saving the error page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not found", { status: 404 })),
    );

    await expect(
      serverClient.downloadProfileFile("profile-1", "equalizer_apo.txt"),
    ).rejects.toThrow("HTTP 404");
  });
});
