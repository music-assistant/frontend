/**
 * The preferences a dashboard renders with. A cast dashboard runs as the
 * dashboard viewer, which has no preferences of its own: it follows the
 * preferences of the user who cast it, fetched from the server and refreshed
 * live as that user changes them. Any other session reads its own.
 */

import { computed, effectScope, ref, watch, type ComputedRef } from "vue";
import { useUserPreferences } from "@/composables/userPreferences";
import { api, ConnectionState } from "@/plugins/api";
import { EventType } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import router from "@/plugins/router";

// The casting user's preferences, as the server filtered them for this cast.
const viewerPreferences = ref<Record<string, unknown>>({});
let viewerPreferencesSyncStarted = false;

/**
 * A dashboard preference as this session should render it: the own user's
 * stored preference, or, for a dashboard viewer, the casting user's.
 */
export function dashboardPreference<T>(
  key: string,
  fallback: T,
): ComputedRef<T> {
  const { getPreference } = useUserPreferences();
  const ownPreference = getPreference<T>(key, fallback);
  return computed(() => {
    if (authManager.isDashboardViewer()) {
      return (viewerPreferences.value[key] as T | undefined) ?? fallback;
    }
    // A reset stores null, which means the default here as well.
    return ownPreference.value ?? fallback;
  });
}

/**
 * Start following the casting user's preferences on a dashboard viewer, so
 * dashboardPreference resolves to them. Every dashboard view calls this before
 * it reads a preference.
 */
export function useDashboardPreferences() {
  if (authManager.isDashboardViewer()) startViewerPreferencesSync();
  return { dashboardPreference };
}

// The cast this display shows: the dashboard_id the server put in its launched
// url and the viewer_key that proves it, or undefined without both.
function currentCast(): { dashboardId: string; viewerKey: string } | undefined {
  const { dashboard_id: dashboardId, viewer_key: viewerKey } =
    router.currentRoute.value.query;
  if (typeof dashboardId !== "string" || typeof viewerKey !== "string") {
    return undefined;
  }
  return { dashboardId, viewerKey };
}

// Module-level singleton, started on first use, in a detached scope so the
// first hosting component's unmount cannot dispose it. Re-fetched on the
// sessions-updated event, which the server also signals when the casting user
// changes their preferences.
function startViewerPreferencesSync(): void {
  if (viewerPreferencesSyncStarted) return;
  viewerPreferencesSyncStarted = true;
  effectScope(true).run(() => {
    let fetchRequestId = 0;
    const fetchViewerPreferences = async () => {
      const cast = currentCast();
      if (!cast) return;
      // Only the latest request may land, whatever order responses arrive in.
      const requestId = ++fetchRequestId;
      try {
        const preferences = await api.sendCommand<Record<string, unknown>>(
          "dashboard/viewer_preferences",
          { dashboard_id: cast.dashboardId, viewer_key: cast.viewerKey },
          // a failing fetch would otherwise toast on a display nobody can reach
          { suppressGlobalError: true },
        );
        if (requestId === fetchRequestId) {
          viewerPreferences.value = preferences ?? {};
        }
      } catch (error) {
        console.warn("[dashboard] could not fetch viewer preferences:", error);
      }
    };
    const castKey = () => {
      const cast = currentCast();
      return cast && `${cast.dashboardId}:${cast.viewerKey}`;
    };
    // A re-cast swaps the key while connected: the previous cast's choices, and
    // any response still in flight for it, must not show on the new one.
    watch(castKey, () => {
      fetchRequestId++;
      viewerPreferences.value = {};
    });
    // Watched rather than fetched once: a cast receiver boots straight into a
    // dashboard route, so the connection is often still coming up when the
    // hosting view mounts.
    watch(
      () => {
        const ready =
          api.state.value === ConnectionState.AUTHENTICATED ||
          api.state.value === ConnectionState.INITIALIZED;
        return ready ? castKey() : undefined;
      },
      (readyCast) => {
        if (readyCast) void fetchViewerPreferences();
      },
      { immediate: true },
    );
    api.subscribe(EventType.DASHBOARD_SESSIONS_UPDATED, () => {
      void fetchViewerPreferences();
    });
  });
}
