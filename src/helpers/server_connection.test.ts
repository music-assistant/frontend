import { getCurrentConnectionIdentity } from "@/helpers/server_connection";
import { api } from "@/plugins/api";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  currentRemoteId: { value: null as string | null },
}));

vi.mock("@/plugins/api", async () => {
  const { ref } = await import("vue");
  return { api: { baseUrl: "", isRemoteConnection: ref(false) } };
});
vi.mock("@/plugins/remote", () => ({
  remoteConnectionManager: { currentRemoteId: mocks.currentRemoteId },
}));

describe("getCurrentConnectionIdentity", () => {
  it("is the address of a direct connection", () => {
    api.isRemoteConnection.value = false;
    api.baseUrl = "https://ma.local/music/";
    mocks.currentRemoteId.value = "ABCDEFGH1234512345ABCDEFGH";

    expect(getCurrentConnectionIdentity()).toBe("local:https://ma.local/music");
  });

  it("is the remote ID of a connection over Remote Access", () => {
    api.isRemoteConnection.value = true;
    api.baseUrl = "";
    mocks.currentRemoteId.value = "ABCDEFGH1234512345ABCDEFGH";

    expect(getCurrentConnectionIdentity()).toBe(
      "remote:ABCDEFGH1234512345ABCDEFGH",
    );
  });

  it("is undefined without a connection", () => {
    api.isRemoteConnection.value = false;
    api.baseUrl = "";

    expect(getCurrentConnectionIdentity()).toBeUndefined();
  });
});
