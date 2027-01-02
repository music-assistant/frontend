import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useMediaPlayState } from "./useMediaPlayState";

const { api } = vi.hoisted(() => ({
  api: { state: { value: "initialized" } },
}));
vi.mock("@/plugins/api", () => ({
  default: api,
  ConnectionState: { INITIALIZED: "initialized" },
}));

describe("useMediaPlayState", () => {
  beforeEach(() => {
    api.state = ref("initialized");
  });

  it("tracks connection readiness", () => {
    const state = useMediaPlayState();
    expect(state.connected.value).toBe(true);
    api.state.value = "reconnecting";
    expect(state.connected.value).toBe(false);
  });
});
