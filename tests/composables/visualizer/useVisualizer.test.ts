/**
 * Tests for the visualizer's per-player preferences and their defaults, plus
 * the dashboard viewer, which follows the casting user's switch for its
 * dashboard type instead. Dashboard viewers that cannot render also report
 * their (negative) capability, since nothing else on such a display would.
 */
import {
  useVisualizer,
  visualizerEnabledForPlayer,
} from "@/composables/visualizer/useVisualizer";
import {
  VISUALIZER_BLUR_DEFAULT,
  VISUALIZER_OPACITY_DEFAULT,
} from "@/composables/visualizer/state";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reactive, ref } from "vue";

const relayMocks = vi.hoisted(() => ({
  reportVisualizerCapability: vi.fn(async () => {}),
}));
// availability and capability read through refs, so a mid-test change
// invalidates the composable's computeds the way the real reactive store does
const relayFlags = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return { available: ref(true), canRender: ref(true) };
});
vi.mock("@/plugins/visualizer-relay", () => ({
  reportVisualizerCapability: relayMocks.reportVisualizerCapability,
  visualizerCanRender: () => relayFlags.canRender.value,
  visualizerProviderAvailable: () => relayFlags.available.value,
}));

const eqBarsFlags = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return { available: ref(true), canRender: ref(true) };
});
vi.mock("@/plugins/eqbars-relay", () => ({
  eqBarsCanRender: () => eqBarsFlags.canRender.value,
  eqBarsProviderAvailable: () => eqBarsFlags.available.value,
}));

const authMocks = vi.hoisted(() => ({
  authManager: {
    isDashboardViewer: vi.fn(() => false),
    // what the expert mode default asks; not an admin here
    hasScope: vi.fn(() => false),
  },
}));
vi.mock("@/plugins/auth", () => authMocks);

const storeMock = vi.hoisted(() => ({
  store: { currentUser: { preferences: {} as Record<string, unknown> } },
}));
vi.mock("@/plugins/store", () => storeMock);

const preferenceMocks = vi.hoisted(() => ({
  setUserPreference: vi.fn(async () => {}),
}));
vi.mock("@/composables/userPreferences", () => ({
  setUserPreference: preferenceMocks.setUserPreference,
  useUserPreferences: () => ({
    getPreference: (_key: string, fallback: unknown) => ref(fallback),
  }),
}));

const apiMocks = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return {
    sendCommand: vi.fn(async (): Promise<Record<string, unknown>> => ({})),
    subscribe: vi.fn((_event: string, _callback: () => void) => () => {}),
    state: ref("authenticated"),
    isRemoteConnection: ref(false),
    players: {} as Record<string, { legacy_ids: string[] }>,
  };
});
vi.mock("@/plugins/api", () => ({
  api: apiMocks,
  default: apiMocks,
  ConnectionState: {
    CONNECTING: "connecting",
    AUTHENTICATED: "authenticated",
    INITIALIZED: "initialized",
  },
}));

const routerMock = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return {
    currentRoute: ref({
      path: "/party",
      query: {} as Record<string, string>,
    }),
  };
});
vi.mock("@/plugins/router", () => ({ default: routerMock }));

// The module keeps singleton watch state; a fresh import per test keeps the
// tests order-independent.
async function importComposable() {
  vi.resetModules();
  return await import("@/composables/visualizer/useVisualizer");
}

describe("visualizerEnabledForPlayer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storeMock.store.currentUser = { preferences: {} };
    apiMocks.players = {};
  });

  it("follows the expert mode until the preference is set", () => {
    storeMock.store.currentUser.preferences["expert_mode"] = true;
    expect(visualizerEnabledForPlayer("kitchen")).toBe(true);

    storeMock.store.currentUser.preferences["expert_mode"] = false;
    expect(visualizerEnabledForPlayer("kitchen")).toBe(false);

    storeMock.store.currentUser.preferences["expert_mode"] = true;
    storeMock.store.currentUser.preferences["visualizer_enabled"] = false;
    expect(visualizerEnabledForPlayer("kitchen")).toBe(false);
  });

  it("honours the preference, with the per-player one winning", () => {
    storeMock.store.currentUser.preferences["visualizer_enabled"] = true;
    expect(visualizerEnabledForPlayer("kitchen")).toBe(true);
    storeMock.store.currentUser.preferences["visualizer_enabled.kitchen"] =
      false;
    expect(visualizerEnabledForPlayer("kitchen")).toBe(false);
  });

  it("keeps the per-player preference of a player merged into this one", () => {
    apiMocks.players = { kitchen: { legacy_ids: ["absorbed"] } };
    storeMock.store.currentUser.preferences["visualizer_enabled"] = true;
    storeMock.store.currentUser.preferences["visualizer_enabled.absorbed"] =
      false;
    expect(visualizerEnabledForPlayer("kitchen")).toBe(false);

    storeMock.store.currentUser.preferences["visualizer_enabled.kitchen"] =
      true;
    expect(visualizerEnabledForPlayer("kitchen")).toBe(true);
  });
});

describe("blur and opacity defaults", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // The same two numbers used to sit hardcoded in four places; these assertions
  // are what stops them drifting apart again.
  it("falls back to the shared constants when nothing is stored", () => {
    const { visualizerBlurPref, visualizerOpacityPref } =
      useVisualizer("kitchen");
    expect(visualizerBlurPref.value).toBe(VISUALIZER_BLUR_DEFAULT);
    expect(visualizerOpacityPref.value).toBe(VISUALIZER_OPACITY_DEFAULT);
  });

  it("starts unblurred at 40%, on a step the slider can land on", () => {
    expect(VISUALIZER_BLUR_DEFAULT).toBe(0);
    expect(VISUALIZER_OPACITY_DEFAULT).toBe(40);
    // the opacity slider runs 10..100 in steps of 5
    expect(VISUALIZER_OPACITY_DEFAULT % 5).toBe(0);
  });
});

describe("visualizer enabled state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storeMock.store.currentUser = { preferences: {} };
    authMocks.authManager.isDashboardViewer.mockReturnValue(false);
  });

  // the dashboard switches describe cast displays, not the user's own screens
  it("leaves a regular session off when no preference is stored", async () => {
    const { useVisualizer, visualizerEnabledForPlayer } =
      await importComposable();
    const { visualizerEnabledPref } = useVisualizer(undefined, "party");
    await flushPromises();
    expect(visualizerEnabledPref.value).toBe(false);
    expect(visualizerEnabledForPlayer()).toBe(false);
  });

  it("lets an explicit global preference win over the default", async () => {
    const { useVisualizer, visualizerEnabledForPlayer } =
      await importComposable();
    const { visualizerEnabledPref } = useVisualizer();
    await flushPromises();
    storeMock.store.currentUser.preferences["visualizer_enabled"] = true;
    expect(visualizerEnabledPref.value).toBe(true);
    expect(visualizerEnabledForPlayer()).toBe(true);
  });

  it("lets a per-player preference override everything", async () => {
    const { useVisualizer, visualizerEnabledForPlayer } =
      await importComposable();
    useVisualizer();
    await flushPromises();
    storeMock.store.currentUser.preferences["visualizer_enabled"] = true;
    storeMock.store.currentUser.preferences["visualizer_enabled.p1"] = false;
    expect(visualizerEnabledForPlayer("p1")).toBe(false);
    expect(visualizerEnabledForPlayer("p2")).toBe(true);
  });

  it("reports a negative capability for dashboard viewers without WebGL2", async () => {
    authMocks.authManager.isDashboardViewer.mockReturnValue(true);
    // jsdom has no WebGL2, so isVisualizerSupported() is genuinely false here,
    // matching the display this path exists for.
    const { useVisualizer } = await importComposable();
    useVisualizer();
    await flushPromises();
    expect(relayMocks.reportVisualizerCapability).toHaveBeenCalledWith(
      "none",
      undefined,
      "WebGL2 or WebAssembly unavailable in this browser",
    );
  });

  it("reports why a remote dashboard viewer shows no visualizer", async () => {
    authMocks.authManager.isDashboardViewer.mockReturnValue(true);
    apiMocks.isRemoteConnection.value = true;
    try {
      const { useVisualizer } = await importComposable();
      useVisualizer();
      await flushPromises();
    } finally {
      apiMocks.isRemoteConnection.value = false;
    }
    expect(relayMocks.reportVisualizerCapability).toHaveBeenCalledWith(
      "none",
      undefined,
      "relay unreachable over a remote connection",
    );
  });

  it("does not report capability for regular sessions", async () => {
    const { useVisualizer } = await importComposable();
    useVisualizer();
    await flushPromises();
    expect(relayMocks.reportVisualizerCapability).not.toHaveBeenCalled();
  });
});

describe("eq bars enabled state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // reactive, the way the real store is: computeds must see pref writes
    storeMock.store.currentUser = reactive({
      preferences: {} as Record<string, unknown>,
    });
    authMocks.authManager.isDashboardViewer.mockReturnValue(false);
    eqBarsFlags.available.value = true;
    eqBarsFlags.canRender.value = true;
    relayFlags.available.value = true;
    relayFlags.canRender.value = true;
  });

  it("stays off in expert mode until the preference is set", async () => {
    // EQ bars wins at read time, so following the expert mode default would
    // silently replace MilkDrop the moment the plugin loads.
    const { useVisualizer, eqBarsEnabledForPlayer } = await importComposable();
    const { eqBarsEnabledPref } = useVisualizer("p1");
    await flushPromises();

    storeMock.store.currentUser.preferences["expert_mode"] = true;
    expect(eqBarsEnabledForPlayer("p1")).toBe(false);
    expect(eqBarsEnabledPref.value).toBe(false);

    storeMock.store.currentUser.preferences["eq_bars_enabled"] = true;
    expect(eqBarsEnabledForPlayer("p1")).toBe(true);
    expect(eqBarsEnabledPref.value).toBe(true);
  });

  it("lets a per-player preference override the global switch", async () => {
    const { eqBarsEnabledForPlayer } = await importComposable();
    storeMock.store.currentUser.preferences["eq_bars_enabled"] = true;
    storeMock.store.currentUser.preferences["eq_bars_enabled.p1"] = false;
    expect(eqBarsEnabledForPlayer("p1")).toBe(false);
    expect(eqBarsEnabledForPlayer("p2")).toBe(true);
  });

  it("lets a per-player choice of either type win over the global defaults", async () => {
    const { eqBarsEnabledForPlayer, visualizerEnabledForPlayer } =
      await importComposable();
    const prefs = storeMock.store.currentUser.preferences;

    // player pinned to MilkDrop: enabling EQ bars globally must not steal it
    prefs["visualizer_enabled.p1"] = true;
    prefs["eq_bars_enabled"] = true;
    expect(eqBarsEnabledForPlayer("p1")).toBe(false);
    expect(visualizerEnabledForPlayer("p1")).toBe(true);

    // player pinned to EQ bars: the global MilkDrop default must not claim it
    delete prefs["visualizer_enabled.p1"];
    prefs["eq_bars_enabled.p1"] = true;
    expect(visualizerEnabledForPlayer("p1")).toBe(false);
    expect(eqBarsEnabledForPlayer("p1")).toBe(true);

    // a player whose visualizer is off per-player stays off for the other type
    prefs["visualizer_enabled.p1"] = false;
    delete prefs["eq_bars_enabled.p1"];
    expect(eqBarsEnabledForPlayer("p1")).toBe(false);
  });

  it("selects eq_bars only while enabled and the plugin is loaded", async () => {
    const { useVisualizer } = await importComposable();
    const { activeVisualizerType, visualizerActive } = useVisualizer("p1");
    await flushPromises();
    expect(activeVisualizerType.value).toBe("milkdrop");

    storeMock.store.currentUser.preferences["eq_bars_enabled"] = true;
    expect(activeVisualizerType.value).toBe("eq_bars");
    expect(visualizerActive.value).toBe(true);

    // the preference may outlive the plugin: fall back to MilkDrop
    eqBarsFlags.available.value = false;
    expect(activeVisualizerType.value).toBe("milkdrop");

    eqBarsFlags.available.value = true;
    eqBarsFlags.canRender.value = false;
    expect(visualizerActive.value).toBe(false);
  });

  it("resolves to eq_bars when it is the only visualizer plugin", async () => {
    const { useVisualizer } = await importComposable();
    relayFlags.available.value = false;
    const { activeVisualizerType, activeTypeEnabled } = useVisualizer("p1");
    await flushPromises();
    expect(activeVisualizerType.value).toBe("eq_bars");
    // unfilled: the MilkDrop preference (on for expert users) must not
    // leak through as the EQ bars button state
    expect(activeTypeEnabled.value).toBe(false);
    storeMock.store.currentUser.preferences["expert_mode"] = true;
    expect(activeTypeEnabled.value).toBe(false);
  });

  it("lets the dashboard switch alone enable EQ bars on an EQ-bars-only server", async () => {
    authMocks.authManager.isDashboardViewer.mockReturnValue(true);
    apiMocks.state.value = "authenticated";
    routerMock.currentRoute.value = {
      path: "/party",
      query: { dashboard_id: "d1", viewer_key: "k" },
    };
    apiMocks.sendCommand.mockResolvedValue({
      "dashboard.party.show_visualizer": true,
    });
    relayFlags.available.value = false;

    const { useVisualizer } = await importComposable();
    const { eqBarsEnabledPref } = useVisualizer("p1", "party");
    await flushPromises();
    expect(eqBarsEnabledPref.value).toBe(true);
  });

  it("still needs the casting user's EQ bars switch on a MilkDrop server", async () => {
    authMocks.authManager.isDashboardViewer.mockReturnValue(true);
    apiMocks.state.value = "authenticated";
    routerMock.currentRoute.value = {
      path: "/party",
      query: { dashboard_id: "d1", viewer_key: "k" },
    };
    apiMocks.sendCommand.mockResolvedValue({
      "dashboard.party.show_visualizer": true,
    });

    const { useVisualizer } = await importComposable();
    const { eqBarsEnabledPref } = useVisualizer("p1", "party");
    await flushPromises();
    expect(eqBarsEnabledPref.value).toBe(false);
  });

  it("makes the two toggles mutually exclusive", async () => {
    const { toggleVisualizerForPlayer, toggleEqBarsForPlayer } =
      await importComposable();

    toggleEqBarsForPlayer("p1");
    expect(preferenceMocks.setUserPreference).toHaveBeenCalledWith(
      "eq_bars_enabled.p1",
      true,
    );
    expect(preferenceMocks.setUserPreference).toHaveBeenCalledWith(
      "visualizer_enabled.p1",
      false,
    );

    preferenceMocks.setUserPreference.mockClear();
    storeMock.store.currentUser.preferences["eq_bars_enabled.p1"] = true;
    toggleVisualizerForPlayer("p1");
    expect(preferenceMocks.setUserPreference).toHaveBeenCalledWith(
      "visualizer_enabled.p1",
      true,
    );
    expect(preferenceMocks.setUserPreference).toHaveBeenCalledWith(
      "eq_bars_enabled.p1",
      false,
    );
  });

  it("toggles the active type, defaulting to what the server can render", async () => {
    const { useVisualizer } = await importComposable();
    const { toggleActiveVisualizer } = useVisualizer("p1");
    await flushPromises();

    // only the EQ bars plugin loaded: the toggle drives eq_bars, not a
    // MilkDrop that cannot render
    relayFlags.available.value = false;
    toggleActiveVisualizer();
    expect(preferenceMocks.setUserPreference).toHaveBeenCalledWith(
      "eq_bars_enabled.p1",
      true,
    );

    // with EQ bars enabled it is the active type; the toggle turns it off
    preferenceMocks.setUserPreference.mockClear();
    storeMock.store.currentUser.preferences["eq_bars_enabled.p1"] = true;
    toggleActiveVisualizer();
    expect(preferenceMocks.setUserPreference).toHaveBeenCalledWith(
      "eq_bars_enabled.p1",
      false,
    );

    // a MilkDrop-capable server with both off toggles MilkDrop
    preferenceMocks.setUserPreference.mockClear();
    storeMock.store.currentUser.preferences["eq_bars_enabled.p1"] = false;
    relayFlags.available.value = true;
    toggleActiveVisualizer();
    expect(preferenceMocks.setUserPreference).toHaveBeenCalledWith(
      "visualizer_enabled.p1",
      true,
    );
  });
});

// The launched url carries the display's id and key in the route query.
function viewerQuery(query: Record<string, string>) {
  routerMock.currentRoute.value.query = query;
}

describe("viewer preferences", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storeMock.store.currentUser = { preferences: {} };
    authMocks.authManager.isDashboardViewer.mockReturnValue(true);
    apiMocks.sendCommand.mockResolvedValue({});
    apiMocks.state.value = "authenticated";
    // A fresh ref, so watchers left over from earlier tests stop seeing changes
    routerMock.currentRoute = ref({ path: "/party", query: {} });
    viewerQuery({ dashboard_id: "chromecast_abc", viewer_key: "secret-key" });
  });

  it("renders with the casting user's preferences", async () => {
    apiMocks.sendCommand.mockResolvedValue({
      visualizer_preset: "martin - mandelbox explorer",
      visualizer_opacity: 55,
    });
    const { useVisualizer } = await importComposable();
    const { visualizerPresetPref, visualizerOpacityPref } = useVisualizer();
    await flushPromises();

    expect(apiMocks.sendCommand).toHaveBeenCalledWith(
      "dashboard/viewer_preferences",
      {
        dashboard_id: "chromecast_abc",
        viewer_key: "secret-key",
      },
      // never toasts on a display nobody can reach
      { suppressGlobalError: true },
    );
    expect(visualizerPresetPref.value).toBe("martin - mandelbox explorer");
    expect(visualizerOpacityPref.value).toBe(55);
  });

  it.each([
    ["no params", {}],
    ["no viewer key", { dashboard_id: "chromecast_abc" }],
    ["no dashboard id", { viewer_key: "secret-key" }],
  ])("does not request preferences with %s", async (_name, query) => {
    viewerQuery(query);
    const { useVisualizer } = await importComposable();
    useVisualizer();
    await flushPromises();
    expect(apiMocks.sendCommand).not.toHaveBeenCalled();
  });

  it("does not request preferences outside a dashboard viewer", async () => {
    authMocks.authManager.isDashboardViewer.mockReturnValue(false);
    const { useVisualizer } = await importComposable();
    useVisualizer();
    await flushPromises();
    expect(apiMocks.sendCommand).not.toHaveBeenCalled();
  });

  it("requests preferences once with both params", async () => {
    const { useVisualizer } = await importComposable();
    useVisualizer();
    await flushPromises();
    expect(apiMocks.sendCommand).toHaveBeenCalledTimes(1);
  });

  it("leaves the reads free of side effects until useVisualizer starts them", async () => {
    const { useVisualizer, visualizerEnabledForPlayer, visualizerPreference } =
      await importComposable();
    visualizerEnabledForPlayer("p1");
    expect(visualizerPreference("visualizer_preset", "").value).toBe("");
    await flushPromises();
    expect(apiMocks.sendCommand).not.toHaveBeenCalled();

    useVisualizer();
    await flushPromises();
    expect(apiMocks.sendCommand).toHaveBeenCalledTimes(1);
  });

  it("waits for the connection before fetching", async () => {
    apiMocks.state.value = "connecting";
    const { useVisualizer } = await importComposable();
    useVisualizer();
    await flushPromises();
    expect(apiMocks.sendCommand).not.toHaveBeenCalledWith(
      "dashboard/viewer_preferences",
      expect.anything(),
      expect.anything(),
    );

    apiMocks.state.value = "authenticated";
    await flushPromises();
    expect(apiMocks.sendCommand).toHaveBeenCalledWith(
      "dashboard/viewer_preferences",
      expect.anything(),
      expect.anything(),
    );
  });

  it("follows the switch of its dashboard type, not the player toggles", async () => {
    apiMocks.sendCommand.mockResolvedValue({
      visualizer_enabled: true,
      "visualizer_enabled.p1": true,
      "dashboard.now_playing.show_visualizer": true,
      "dashboard.party.show_visualizer": false,
    });
    const { useVisualizer } = await importComposable();
    const party = useVisualizer("p1", "party");
    const nowPlaying = useVisualizer("p1", "now_playing");
    await flushPromises();

    expect(party.visualizerEnabledPref.value).toBe(false);
    expect(nowPlaying.visualizerEnabledPref.value).toBe(true);
  });

  it("refetches with the new key when a re-cast replaces the route query", async () => {
    const { useVisualizer } = await importComposable();
    useVisualizer();
    await flushPromises();
    expect(apiMocks.sendCommand).toHaveBeenCalledTimes(1);

    viewerQuery({ dashboard_id: "chromecast_abc", viewer_key: "new-key" });
    await flushPromises();
    expect(apiMocks.sendCommand).toHaveBeenCalledTimes(2);
    expect(apiMocks.sendCommand).toHaveBeenLastCalledWith(
      "dashboard/viewer_preferences",
      { dashboard_id: "chromecast_abc", viewer_key: "new-key" },
      expect.anything(),
    );
  });

  it("refreshes when the dashboard sessions update", async () => {
    const { useVisualizer } = await importComposable();
    const { visualizerPresetPref } = useVisualizer();
    await flushPromises();
    expect(visualizerPresetPref.value).toBe("");

    // the server signals sessions-updated when the owner's preferences change
    const sessionsUpdatedHandler = apiMocks.subscribe.mock.calls[0][1];
    apiMocks.sendCommand.mockResolvedValue({ visualizer_preset: "new pick" });
    sessionsUpdatedHandler();
    await flushPromises();
    expect(visualizerPresetPref.value).toBe("new pick");
  });

  it("keeps the latest response when fetches resolve out of order", async () => {
    const resolvers: ((value: Record<string, unknown>) => void)[] = [];
    apiMocks.sendCommand.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>((resolve) => {
          resolvers.push(resolve);
        }),
    );
    const { useVisualizer } = await importComposable();
    const { visualizerPresetPref } = useVisualizer();
    await flushPromises();
    apiMocks.subscribe.mock.calls[0][1]();
    await flushPromises();
    expect(resolvers).toHaveLength(2);

    resolvers[1]({ visualizer_preset: "newer pick" });
    await flushPromises();
    resolvers[0]({ visualizer_preset: "stale pick" });
    await flushPromises();

    expect(visualizerPresetPref.value).toBe("newer pick");
  });

  it("stays off when no session owner is known", async () => {
    apiMocks.sendCommand.mockResolvedValue({});
    const { useVisualizer } = await importComposable();
    const { visualizerEnabledPref } = useVisualizer("p1", "party");
    await flushPromises();
    expect(visualizerEnabledPref.value).toBe(false);
  });

  it("drops the previous cast's choices and late answer on a re-cast", async () => {
    const resolvers: ((value: Record<string, unknown>) => void)[] = [];
    apiMocks.sendCommand.mockImplementation(
      () =>
        new Promise<Record<string, unknown>>((resolve) => {
          resolvers.push(resolve);
        }),
    );
    const { useVisualizer } = await importComposable();
    const { visualizerPresetPref } = useVisualizer();
    await flushPromises();
    resolvers[0]({ visualizer_preset: "first cast" });
    await flushPromises();
    apiMocks.subscribe.mock.calls[0][1]();
    await flushPromises();
    expect(resolvers).toHaveLength(2);

    viewerQuery({ dashboard_id: "chromecast_abc", viewer_key: "new-key" });
    await flushPromises();
    // nothing of the previous cast shows while the new one loads
    expect(visualizerPresetPref.value).toBe("");

    resolvers[1]({ visualizer_preset: "previous cast, late" });
    await flushPromises();
    expect(visualizerPresetPref.value).toBe("");

    resolvers[2]({ visualizer_preset: "new cast" });
    await flushPromises();
    expect(visualizerPresetPref.value).toBe("new cast");
  });
});
