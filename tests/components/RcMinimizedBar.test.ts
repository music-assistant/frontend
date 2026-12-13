import RcMinimizedBar from "@/components/room-correction/RcMinimizedBar.vue";
import {
  minimizedSession,
  minimizeSession,
  restoreSession,
} from "@/composables/room-correction/useMinimizedSession";
import { api } from "@/plugins/api";
import { i18n } from "@/plugins/i18n";
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { player } from "../fixtures/player";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

const { client } = vi.hoisted(() => ({
  client: { subscribe: vi.fn(() => () => {}), preview: vi.fn() },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));

enableAutoUnmount(afterEach);

const COMPARING = roomCorrectionSession({
  session_id: "session-7",
  player_id: "player-1",
  state: "result",
  preview: "detailed",
  result: roomCorrectionResult({ selected: "detailed" }),
});

beforeEach(() => {
  client.preview.mockReset().mockResolvedValue(undefined);
  api.players["player-1"] = player({
    player_id: "player-1",
    name: "Living room",
  });
});

afterEach(() => {
  restoreSession();
  delete api.players["player-1"];
});

async function mountBar() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { render: () => null } },
      {
        path: "/adjust/:playerId",
        name: "adjustplayersound",
        component: { render: () => null },
      },
    ],
  });
  await router.push("/");
  const wrapper = mount(RcMinimizedBar, {
    global: { plugins: [i18n, router] },
  });
  return { router, wrapper };
}

const button = (wrapper: VueWrapper, label: string) =>
  wrapper.findAll("button").find((item) => item.text() === label)!;

describe("RcMinimizedBar", () => {
  it("names the speaker and switches its correction", async () => {
    minimizeSession(COMPARING);
    const { wrapper } = await mountBar();
    expect(wrapper.text()).toContain(
      "Comparing room correction on Living room",
    );
    expect(button(wrapper, "On").attributes("aria-pressed")).toBe("true");

    client.preview.mockReturnValue(new Promise(() => {}));
    await button(wrapper, "Off").trigger("click");

    expect(client.preview).toHaveBeenCalledWith("session-7", "off");
    expect(button(wrapper, "Off").attributes("aria-pressed")).toBe("true");
  });

  it("keeps the comparison when unsaved changes hold the way back", async () => {
    minimizeSession(COMPARING);
    const { router, wrapper } = await mountBar();
    const release = router.beforeEach(() => false);

    await button(wrapper, "Back to room correction").trigger("click");
    await flushPromises();
    expect(minimizedSession.value?.sessionId).toBe("session-7");

    release();
    await button(wrapper, "Back to room correction").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe(
      "/adjust/player-1?resume=session-7",
    );
  });
});
