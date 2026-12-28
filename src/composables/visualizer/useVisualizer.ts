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
import { store } from "@/plugins/store";
import {
  reportVisualizerCapability,
  visualizerCanRender,
  visualizerProviderAvailable,
} from "@/plugins/visualizer-relay";

const UNSUPPORTED_REASON = "WebGL2 or WebAssembly unavailable in this browser";

// Up to this opacity the visualizer is only a faint overlay on its host view.
const FAINT_OPACITY_MAX = 50;

// Why this session never mounts a canvas, or null when it can render.
function unrenderableReason(): string | null {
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
 * Whether the visualizer is on for this player (standalone: also usable from
 * plain functions like the player menu builder). Reads reactive store state,
 * so it stays reactive when called inside a computed.
 */
export function visualizerEnabledForPlayer(playerId?: string): boolean {
  const prefs = store.currentUser?.preferences;
  if (playerId) {
    // a player merged into this one brings its preference along
    const playerIds = [playerId, ...(api.players[playerId]?.legacy_ids ?? [])];
    for (const id of playerIds) {
      const override = prefs?.[`visualizer_enabled.${id}`];
      if (override !== undefined) return Boolean(override);
    }
  }
  return expertModeSetting("visualizer_enabled");
}

export function toggleVisualizerForPlayer(playerId?: string): void {
  const key = playerId
    ? `visualizer_enabled.${playerId}`
    : "visualizer_enabled";
  void setUserPreference(key, !visualizerEnabledForPlayer(playerId));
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
  const visualizerEnabledPref = computed(() =>
    dashboardSwitch && authManager.isDashboardViewer()
      ? dashboardSwitch.value
      : visualizerEnabledForPlayer(toValue(playerId)),
  );

  // The visualizer only exists when the milkdrop_visualizer server plugin is loaded.
  const visualizerAvailable = computed(() => visualizerProviderAvailable());

  // "On" also requires that this session can actually draw it: applying the
  // dark-palette / album-art-swap styling while the canvas stays transparent
  // (no WebGL2) would break the plain-background fallback.
  const visualizerActive = computed(
    () =>
      visualizerEnabledPref.value &&
      visualizerAvailable.value &&
      visualizerCanRender(),
  );

  // A dominant visualizer is dark content in any theme, so its host view needs
  // light text and dark palette colors.
  const visualizerDominant = computed(
    () =>
      visualizerActive.value && visualizerOpacityPref.value > FAINT_OPACITY_MAX,
  );

  const toggleVisualizer = () => {
    toggleVisualizerForPlayer(toValue(playerId));
  };

  return {
    visualizerEnabledPref,
    visualizerPresetPref,
    visualizerBlurPref,
    visualizerOpacityPref,
    visualizerAvailable,
    visualizerActive,
    visualizerDominant,
    toggleVisualizer,
  };
}
