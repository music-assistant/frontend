/**
 * Shared wiring for views that host a VisualizerCanvas: the user preferences
 * that parameterize it, plus the gating for when the visualizer is actually on.
 *
 * The on/off state is per player: an explicit `visualizer_enabled.<player_id>`
 * preference wins, with the plain `visualizer_enabled` preference as the
 * default for players never toggled individually (also the settings-page
 * toggle); that preference itself follows the expert mode until it is set.
 * Toggling from a view therefore only affects the player that view is showing,
 * not every display of the user.
 *
 * A cast dashboard runs as the dashboard viewer and renders with the casting
 * user's preferences: their appearance settings, and the visualizer switch of
 * the dashboard type under Profile → Dashboards instead of these toggles.
 */

import {
  computed,
  effectScope,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
} from "vue";
import { setUserPreference } from "@/composables/userPreferences";
import {
  dashboardPreference,
  useDashboardPreferences,
} from "@/composables/useDashboardPreferences";
import {
  VISUALIZER_BLUR_DEFAULT,
  VISUALIZER_OPACITY_DEFAULT,
} from "@/composables/visualizer/state";
import { isVisualizerSupported } from "@/composables/visualizer/useVisualizerEngine";
import {
  DASHBOARD_SHOW_VISUALIZER,
  DASHBOARD_SHOW_VISUALIZER_DEFAULT,
  type VisualizerDashboard,
} from "@/constants";
import { expertModeSetting } from "@/helpers/expert_mode";
import { api } from "@/plugins/api";
import { authManager } from "@/plugins/auth";
import {
  eqBarsCanRender,
  eqBarsProviderAvailable,
} from "@/plugins/eqbars-relay";
import { store } from "@/plugins/store";
import {
  reportVisualizerCapability,
  visualizerCanRender,
  visualizerProviderAvailable,
} from "@/plugins/visualizer-relay";

/** The visualizers the frontend can render, each with its own enable switch. */
export type VisualizerType = "milkdrop" | "eq_bars";

const REMOTE_CONNECTION_REASON = "relay unreachable over a remote connection";
const UNSUPPORTED_REASON = "WebGL2 or WebAssembly unavailable in this browser";

// Why this session never mounts a canvas, or null when it can render.
function unrenderableReason(): string | null {
  if (api.isRemoteConnection.value) return REMOTE_CONNECTION_REASON;
  return isVisualizerSupported() ? null : UNSUPPORTED_REASON;
}

let capabilityWatchStarted = false;

// A cast/TV display that cannot render MilkDrop never mounts the canvas (which
// reports the capable case), so its probe result would stay invisible; report
// the negative from here instead. Watched rather than checked once: a cast
// receiver boots straight into a dashboard route, so the providers map is often
// still loading when the hosting view mounts.
function startCapabilityWatch(): void {
  if (capabilityWatchStarted) return;
  capabilityWatchStarted = true;
  effectScope(true).run(() => {
    watch(
      () => visualizerProviderAvailable(),
      (available) => {
        if (!available || !authManager.isDashboardViewer()) return;
        const reason = unrenderableReason();
        if (reason) void reportVisualizerCapability("none", undefined, reason);
      },
      { immediate: true },
    );
  });
}

/**
 * A visualizer preference as this session should render it: the own user's
 * stored preference, or, for a dashboard viewer, the casting user's.
 */
export function visualizerPreference<T>(
  key: string,
  fallback: T,
): ComputedRef<T> {
  return dashboardPreference(key, fallback);
}

/**
 * Whether the MilkDrop visualizer is on for this player (standalone: also
 * usable from plain functions like the player menu builder). Reads reactive
 * store state, so it stays reactive when called inside a computed.
 */
export function visualizerEnabledForPlayer(playerId?: string): boolean {
  const prefs = store.currentUser?.preferences;
  if (playerId) {
    // a player merged into this one brings its preference along
    const playerIds = [playerId, ...(api.players[playerId]?.legacy_ids ?? [])];
    for (const id of playerIds) {
      const override = prefs?.[`visualizer_enabled.${id}`];
      if (override !== undefined) return Boolean(override);
      // an explicit per-player choice of EQ bars beats the global MilkDrop
      // default: that player picked its visualizer already
      if (prefs?.[`eq_bars_enabled.${id}`] !== undefined) return false;
    }
  }
  return expertModeSetting("visualizer_enabled");
}

/**
 * Whether the EQ bars visualizer is on for this player. Same preference model
 * as visualizerEnabledForPlayer, keyed on `eq_bars_enabled`, except the
 * default stays off regardless of expert mode: EQ bars wins at read time, so
 * an expert-mode default would silently replace MilkDrop the moment the
 * plugin loads.
 */
export function eqBarsEnabledForPlayer(playerId?: string): boolean {
  const prefs = store.currentUser?.preferences;
  if (playerId) {
    const playerIds = [playerId, ...(api.players[playerId]?.legacy_ids ?? [])];
    for (const id of playerIds) {
      const override = prefs?.[`eq_bars_enabled.${id}`];
      if (override !== undefined) return Boolean(override);
      // an explicit per-player choice of MilkDrop beats the global EQ bars
      // default: that player picked its visualizer already
      if (prefs?.[`visualizer_enabled.${id}`] !== undefined) return false;
    }
  }
  return Boolean(prefs?.["eq_bars_enabled"]);
}

// Both visualizers draw in the same layer, so enabling one disables the
// other for that player; EQ bars additionally wins at read time, so an
// inconsistent pair of preferences can never paint both canvases.
export function toggleVisualizerForPlayer(playerId?: string): void {
  const key = playerId
    ? `visualizer_enabled.${playerId}`
    : "visualizer_enabled";
  const enabling = !visualizerEnabledForPlayer(playerId);
  void setUserPreference(key, enabling);
  if (enabling) {
    void setUserPreference(
      playerId ? `eq_bars_enabled.${playerId}` : "eq_bars_enabled",
      false,
    );
  }
}

export function toggleEqBarsForPlayer(playerId?: string): void {
  const key = playerId ? `eq_bars_enabled.${playerId}` : "eq_bars_enabled";
  const enabling = !eqBarsEnabledForPlayer(playerId);
  void setUserPreference(key, enabling);
  if (enabling) {
    void setUserPreference(
      playerId ? `visualizer_enabled.${playerId}` : "visualizer_enabled",
      false,
    );
  }
}

/**
 * The visualizer of a view showing this player. On a dashboard viewer, a
 * dashboard view shows it when the casting user switched it on for that
 * dashboard type; everywhere else it follows the toggles of the player.
 */
export function useVisualizer(
  playerId?: MaybeRefOrGetter<string | undefined>,
  dashboard?: VisualizerDashboard,
) {
  // Every dashboard view hosting a visualizer goes through here, before its
  // canvas reads any preference.
  useDashboardPreferences();
  startCapabilityWatch();
  const visualizerPresetPref = visualizerPreference("visualizer_preset", "");
  const visualizerBlurPref = visualizerPreference(
    "visualizer_blur",
    VISUALIZER_BLUR_DEFAULT,
  );
  const visualizerOpacityPref = visualizerPreference(
    "visualizer_opacity",
    VISUALIZER_OPACITY_DEFAULT,
  );

  const dashboardSwitch =
    dashboard &&
    dashboardPreference(
      DASHBOARD_SHOW_VISUALIZER[dashboard],
      DASHBOARD_SHOW_VISUALIZER_DEFAULT,
    );
  // A cast dashboard resolves the casting user's global EQ bars switch; the
  // per-dashboard switch still gates whether any visualizer shows at all.
  const eqBarsDashboardPref = dashboardPreference("eq_bars_enabled", false);

  // Each visualizer type exists when its server plugin is loaded.
  const milkdropAvailable = computed(() => visualizerProviderAvailable());
  const eqBarsAvailable = computed(() => eqBarsProviderAvailable());
  const visualizerAvailable = computed(
    () => milkdropAvailable.value || eqBarsAvailable.value,
  );

  const visualizerEnabledPref = computed(() =>
    dashboardSwitch && authManager.isDashboardViewer()
      ? dashboardSwitch.value
      : visualizerEnabledForPlayer(toValue(playerId)),
  );
  // On a cast dashboard, the casting user's global switch also gates EQ bars
  // — except on a server with only the EQ bars plugin, where the per-player
  // toggles may be the user's only switches: the dashboard switch alone then
  // turns the bars on.
  const eqBarsEnabledPref = computed(() =>
    dashboardSwitch && authManager.isDashboardViewer()
      ? dashboardSwitch.value &&
        (eqBarsDashboardPref.value || !milkdropAvailable.value)
      : eqBarsEnabledForPlayer(toValue(playerId)),
  );

  // The enabled type: EQ bars when switched on, or when it is the only
  // visualizer the server has; MilkDrop otherwise (the preference may
  // outlive the plugin being disabled).
  const activeVisualizerType = computed<VisualizerType>(() =>
    (eqBarsEnabledPref.value || !milkdropAvailable.value) &&
    eqBarsAvailable.value
      ? "eq_bars"
      : "milkdrop",
  );

  // Whether this session can draw the active type: MilkDrop needs WebGL2,
  // EQ bars only a 2D canvas; both are unreachable over a remote connection.
  const activeTypeCanRender = computed(() =>
    activeVisualizerType.value === "eq_bars"
      ? eqBarsCanRender()
      : visualizerCanRender(),
  );
  const activeTypeEnabled = computed(() =>
    activeVisualizerType.value === "eq_bars"
      ? eqBarsEnabledPref.value
      : visualizerEnabledPref.value,
  );
  const activeTypeAvailable = computed(() =>
    activeVisualizerType.value === "eq_bars"
      ? eqBarsAvailable.value
      : milkdropAvailable.value,
  );

  // "On" also requires that this session can actually draw it: applying the
  // dark-palette / album-art-swap styling while the canvas stays transparent
  // (no WebGL2, or a remote session) would break the plain-background fallback.
  const visualizerActive = computed(
    () =>
      activeTypeEnabled.value &&
      activeTypeAvailable.value &&
      activeTypeCanRender.value,
  );

  const toggleVisualizer = () => {
    toggleVisualizerForPlayer(toValue(playerId));
  };
  const toggleEqBars = () => {
    toggleEqBarsForPlayer(toValue(playerId));
  };
  // Single-toggle affordances (like the party dashboard button) act on the
  // active type; on an EQ-bars-only server that is already EQ bars.
  const toggleActiveVisualizer = () => {
    if (activeVisualizerType.value === "eq_bars") {
      toggleEqBars();
    } else {
      toggleVisualizer();
    }
  };

  return {
    visualizerEnabledPref,
    eqBarsEnabledPref,
    visualizerPresetPref,
    visualizerBlurPref,
    visualizerOpacityPref,
    milkdropAvailable,
    eqBarsAvailable,
    visualizerAvailable,
    activeVisualizerType,
    activeTypeEnabled,
    visualizerActive,
    toggleVisualizer,
    toggleEqBars,
    toggleActiveVisualizer,
  };
}
