import { useWebPlayerPrompt } from "@/composables/useWebPlayerPrompt";
import { api } from "@/plugins/api";
import type { Player } from "@/plugins/api/interfaces";
import { companionMode } from "@/plugins/companion";
import { webPlayer } from "@/plugins/web_player";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { player } from "../fixtures/player";

const { authState, mockSaveDeviceSetting, toastError } = vi.hoisted(() => ({
  authState: { dashboardViewer: false },
  mockSaveDeviceSetting: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/plugins/api", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return { api: reactive({ players: {} as Record<string, Player> }) };
});

vi.mock("@/plugins/auth", () => ({
  authManager: { isDashboardViewer: () => authState.dashboardViewer },
}));

vi.mock("@/plugins/companion", async () => {
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  return { companionMode: ref(false) };
});

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

vi.mock("@/plugins/web_player", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return {
    WEB_PLAYER_ENABLED: "web_player_enabled",
    webPlayer: reactive({
      enabled: null as boolean | null,
      player_id: null as string | null,
    }),
  };
});

vi.mock("@/helpers/device_settings", () => ({
  saveDeviceSetting: mockSaveDeviceSetting,
}));

vi.mock("@/helpers/players", () => ({
  isSelectablePlayer: (candidate?: Player) => Boolean(candidate?.available),
}));

vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

const WEB_PLAYER_ID = "laptop";

function create() {
  const select = vi.fn();
  let prompt!: ReturnType<typeof useWebPlayerPrompt>;
  const wrapper = mount(
    defineComponent({
      setup() {
        prompt = useWebPlayerPrompt(select);
        return () => h("div");
      },
    }),
  );
  return { select, wrapper, ...prompt };
}

// what the server and the web player do once the setting is on
function registerWebPlayer(available = true) {
  webPlayer.player_id = WEB_PLAYER_ID;
  api.players[WEB_PLAYER_ID] = player({ player_id: WEB_PLAYER_ID, available });
}

describe("useWebPlayerPrompt", () => {
  enableAutoUnmount(afterEach);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    authState.dashboardViewer = false;
    companionMode.value = false;
    webPlayer.enabled = null;
    webPlayer.player_id = null;
    api.players = {};
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is offered until this browser has chosen", () => {
    const { visible } = create();
    expect(visible.value).toBe(true);

    webPlayer.enabled = false;
    expect(visible.value).toBe(false);

    webPlayer.enabled = true;
    expect(visible.value).toBe(false);
  });

  it("is not offered in the companion app, which plays by itself", () => {
    companionMode.value = true;

    expect(create().visible.value).toBe(false);
  });

  it("is not offered to a dashboard viewer", () => {
    authState.dashboardViewer = true;

    expect(create().visible.value).toBe(false);
  });

  it("stores a decline as an explicit choice", () => {
    const { decline, enabling } = create();

    decline();

    expect(mockSaveDeviceSetting).toHaveBeenCalledWith(
      "web_player_enabled",
      "false",
    );
    expect(enabling.value).toBe(false);
  });

  it("turns on the web player and selects it once it has registered", async () => {
    const { enable, enabling, select, visible } = create();

    enable();
    expect(mockSaveDeviceSetting).toHaveBeenCalledWith(
      "web_player_enabled",
      "true",
    );
    webPlayer.enabled = true;
    // stays on screen as busy while the player is on its way
    expect(enabling.value).toBe(true);
    expect(visible.value).toBe(true);

    registerWebPlayer(false);
    await nextTick();
    expect(select).not.toHaveBeenCalled();

    api.players[WEB_PLAYER_ID].available = true;
    await nextTick();
    expect(select).toHaveBeenCalledExactlyOnceWith(WEB_PLAYER_ID);
    expect(enabling.value).toBe(false);
    expect(visible.value).toBe(false);

    // the wait is over, so nothing is left to time out
    vi.runAllTimers();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("ignores a second accept while the first is on its way", () => {
    const { enable } = create();

    enable();
    enable();

    expect(mockSaveDeviceSetting).toHaveBeenCalledOnce();
  });

  it("gives up with an error when the web player never registers", async () => {
    const { enable, enabling, select } = create();

    enable();
    vi.runAllTimers();

    expect(enabling.value).toBe(false);
    expect(toastError).toHaveBeenCalledExactlyOnceWith(
      "player_select.web_player_failed",
    );

    registerWebPlayer();
    await nextTick();
    expect(select).not.toHaveBeenCalled();
  });

  it("leaves the selection alone once the wait is cancelled", async () => {
    const { cancelSelect, enable, enabling, select } = create();

    enable();
    cancelSelect();
    expect(enabling.value).toBe(false);

    registerWebPlayer();
    await nextTick();
    vi.runAllTimers();

    expect(select).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("stops waiting when it goes away", async () => {
    const { enable, select, wrapper } = create();

    enable();
    wrapper.unmount();
    registerWebPlayer();
    await nextTick();
    vi.runAllTimers();

    expect(select).not.toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
  });
});
