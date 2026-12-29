<template>
  <!-- the fullscreen player covers the bars, so toasts keep to the bottom there -->
  <Toaster
    rich-colors
    close-button
    :class="store.showFullscreenPlayer ? undefined : 'toaster--above-bars'"
  />

  <!-- Only the public web app can reach a server older than this frontend supports -->
  <ServerOutdated v-if="api.serverOutdated" />

  <!-- Login screen (when not authenticated). On a fresh server's first run
       there is no account to sign in with until the setup wizard has made
       one, so the sign-in waits for that account and stays out of sight
       behind the wizard while it runs. -->
  <Login
    v-else-if="showLogin && !awaitingAccount"
    v-show="!firstRun"
    ref="loginComponent"
    @connected="handleRemoteConnected"
    @authenticated="handleRemoteAuthenticated"
    @local-connect="handleLocalConnect"
  />

  <!-- Main app (when authenticated and service worker ready for remote) -->
  <router-view v-else-if="showMainApp" />

  <!-- Onboarding opens as a modal over whichever layout is showing, so a fresh
       admin or a new member is met by it wherever the app lands them -->
  <OnboardingDialog v-if="showMainApp || firstRun" />

  <!-- Kiosk mode leaves Home Assistant no chrome of its own, and this screen
       carries none of ours: a server that is away or restarting would strand
       the panel on a spinner with nowhere to go. -->
  <HomeAssistantMenuButton
    v-if="showLogin && haState.kioskModeEnabled"
    class="ha-escape-button"
  />

  <PlayerBrowserMediaControls
    v-if="selectedPlayerMediaControlsEnabled"
    :key="webPlayer.tabMode"
  />
  <SendspinPlayer
    v-if="
      [
        WebPlayerMode.SENDSPIN_ONLY,
        WebPlayerMode.SENDSPIN_WITH_CONTROLS,
      ].includes(webPlayer.tabMode) && webPlayer.player_id
    "
    :player-id="webPlayer.player_id"
  />
</template>

<script setup lang="ts">
import HomeAssistantMenuButton from "@/components/HomeAssistantMenuButton.vue";
import ServerOutdated from "@/components/ServerOutdated.vue";
import { Toaster } from "@/components/ui/sonner";
import { loadRoles } from "@/composables/roles";
import { openDeviceSignIn } from "@/composables/useDeviceSignIn";
import { trackLiveSources } from "@/composables/useLiveSources";
import { useReconnectGrace } from "@/composables/useReconnectGrace";
import { initGlobalShortcutsSync } from "@/composables/useShortcuts";
import { useThemePreference } from "@/composables/useThemePreference";
import { sanitizeDashboardViewerPath } from "@/helpers/dashboard_viewer_access";
import {
  BROWSER_MEDIA_CONTROLS,
  BrowserMediaControlsMode,
  FORCE_MOBILE_LAYOUT,
  getBrowserMediaControlsMode,
  readDeviceSetting,
  subscribeToDeviceSetting,
} from "@/helpers/device_settings";
import { takeLinkedDeviceCode } from "@/helpers/device_sign_in";
import { DASHBOARD_VIEWER_PATH_STORAGE_KEY } from "@/helpers/guest_session";
import { FULL_LOGIN_PARAM } from "@/helpers/login_page";
import { shouldOpenWelcome } from "@/helpers/onboarding_access";
import {
  isMediaSessionDisabled,
  resetMediaSession,
} from "@/helpers/mediaSession";
import { rememberKnownServer } from "@/helpers/known_servers";
import { getCurrentConnectionIdentity } from "@/helpers/server_connection";
import { canLinkSignIns } from "@/helpers/users";
import { api, ConnectionState } from "@/plugins/api";
import { CoreState, EventType, Scope } from "@/plugins/api/interfaces";
import { toast } from "vue-sonner";
import { getDeviceName } from "@/plugins/api/helpers";
import authManager from "@/plugins/auth";
import {
  AVAILABLE_LOCALES,
  canonicalizeLocale,
  i18n,
  resolveLocale,
  switchLocale,
} from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import "vue-sonner/style.css";
import SendspinPlayer from "./components/SendspinPlayer.vue";
import PlayerBrowserMediaControls from "./layouts/default/PlayerOSD/PlayerBrowserMediaControls.vue";
import {
  pruneStaleProviderFilters,
  refreshCurrentUser,
} from "./composables/userPreferences";
import { initializeCompanionIntegration } from "./plugins/companion";
import {
  getKioskModePreference,
  haState,
  subscribeToHAProperties,
  unsubscribeFromHAProperties,
} from "./plugins/homeassistant";
import { DEFAULT_PAGE_TITLE, getPageTitle } from "@/helpers/pageTitle";
import type { User } from "./plugins/api/interfaces";
import { remoteConnectionManager } from "./plugins/remote";
import { httpProxyBridge } from "./plugins/remote/http-proxy";
import type { ITransport } from "./plugins/remote/transport";
import {
  initializeWebPlayerModeSync,
  isPlaybackMode,
  webPlayer,
  WebPlayerMode,
} from "./plugins/web_player";
import Login from "./views/Login.vue";
import OnboardingDialog from "@/components/onboarding/OnboardingDialog.vue";
import { useUserPreferences } from "@/composables/userPreferences";
import {
  enterFirstRunSetup,
  useFirstRunSetup,
} from "@/composables/useFirstRunSetup";
import { useOnboarding } from "@/composables/useOnboarding";
import { offerOnboardingSurvey } from "@/composables/useOnboardingSurvey";
import { offerPasskey } from "@/composables/usePasskeyOffer";
import { offerSeasonalWrap } from "@/composables/useSeasonalWrap";

const router = useRouter();
// the wizard for a fresh install and the welcome for a new member both open as
// a modal over the app; opened here, before the app is shown, so a fresh
// sign-in never flashes the app behind them first
const {
  open: openOnboarding,
  paused: setupPaused,
  active: onboardingActive,
} = useOnboarding();
const { firstRun, awaitingAccount } = useFirstRunSetup();

// A fresh server without Home Assistant sends the browser to its setup page,
// where the first admin account is made: the setup wizard opens on that step
// straight away, before anything can sign in, and carries on from there once
// the account is there.
if (enterFirstRunSetup()) openOnboarding();
const route = useRoute();
const { applyThemePreference: setTheme } = useThemePreference();
const mediaSessionDisabled = computed(() =>
  isMediaSessionDisabled(route, authManager.isGuestAccessSession()),
);
const selectedPlayerMediaControlsEnabled = computed(
  () =>
    !mediaSessionDisabled.value &&
    webPlayer.interacted &&
    webPlayer.browserControlsMode === BrowserMediaControlsMode.ACTIVE_PLAYER &&
    webPlayer.audioSource === WebPlayerMode.CONTROLS_ONLY &&
    webPlayer.tabMode === WebPlayerMode.CONTROLS_ONLY,
);
const browserMediaControlsEnabled = ref(true);

const applyBrowserMediaControlsEnabled = () => {
  browserMediaControlsEnabled.value =
    getBrowserMediaControlsMode() !== BrowserMediaControlsMode.DISABLED;
};

watch(
  [
    () => store.activePlayer?.current_media?.title,
    () => store.activePlayer?.current_media?.artist,
    browserMediaControlsEnabled,
  ],
  ([title, artist, controlsEnabled]) => {
    document.title = controlsEnabled
      ? getPageTitle(title ?? undefined, artist ?? undefined)
      : DEFAULT_PAGE_TITLE;
  },
  { immediate: true },
);

watch(
  [
    mediaSessionDisabled,
    selectedPlayerMediaControlsEnabled,
    () => webPlayer.tabMode,
  ],
  ([disabled, selectedControlsEnabled, tabMode]) => {
    if (disabled || (!isPlaybackMode(tabMode) && !selectedControlsEnabled)) {
      resetMediaSession();
    }
  },
  { immediate: true },
);

const isConnected = ref(false);
const loginComponent = ref<InstanceType<typeof Login> | null>(null);

// Keep the app mounted while a dropped connection recovers, instead of bouncing
// through the login screen.
const recovering = useReconnectGrace(api.state);

const showLogin = computed(
  () => api.state.value !== ConnectionState.INITIALIZED && !recovering.value,
);

// Show main app when API is initialized or recovering AND (not remote OR service worker is ready)
const showMainApp = computed(() => {
  if (api.state.value !== ConnectionState.INITIALIZED && !recovering.value) {
    return false;
  }
  // For remote connections, also require service worker to be ready
  if (api.isRemoteConnection.value && !httpProxyBridge.isReady.value) {
    return false;
  }
  return true;
});

const interactedHandler = function () {
  webPlayer.setInteracted();
  window.removeEventListener("click", interactedHandler, { capture: true });
};

/**
 * Tear down a guest session that the server no longer accepts.
 *
 * :return: True when the tab is being reloaded into the full application, so
 *     the caller must not continue.
 */
const handleEndedGuestSession = (): boolean =>
  authManager.endRejectedGuestSession().outcome === "own-session-restored";

// set by a sign-in with a password, for the initialization that follows it
let signedInWithPassword = false;

const handleRemoteConnected = async (transport: ITransport) => {
  isConnected.value = true;

  try {
    await api.initialize(transport);
  } catch (error) {
    console.error("[App] Failed to initialize API with transport:", error);
    loginComponent.value?.handleConnectionError(error);
  }
};

const handleRemoteAuthenticated = async (credentials: {
  username?: string;
  password?: string;
  token?: string;
  user?: User;
}) => {
  try {
    let { user, token } = credentials;
    if (credentials.username && credentials.password) {
      ({ user, token } = await api.loginWithCredentials(
        credentials.username,
        credentials.password,
        getDeviceName(),
      ));
      signedInWithPassword = true;
    }
    if (!user) throw new Error("Invalid authentication credentials");
    if (token) {
      authManager.setToken(token, getCurrentConnectionIdentity());
      if (
        api.isRemoteConnection.value &&
        !authManager.isGuestSessionToken(token)
      ) {
        rememberKnownServer(remoteConnectionManager.currentRemoteId.value);
      }
    }

    // Update remote connection manager
    if (
      !authManager.isGuestAccessSession() &&
      !authManager.isDashboardViewer()
    ) {
      remoteConnectionManager.rememberCurrentRemoteConnection();
    }
    remoteConnectionManager.setAuthenticated(
      api.serverInfo.value?.server_id || undefined,
    );
    publishAuthenticated(user);
  } catch (error) {
    console.error("[App] Authentication failed:", error);
    if (loginComponent.value) {
      loginComponent.value.handleAuthenticationError(error);
    }
  }
};

const handleLocalConnect = async (serverAddress: string) => {
  if (api.state.value !== ConnectionState.DISCONNECTED) {
    console.debug("[App] API already initialized, skipping");
    return;
  }
  authManager.setBaseUrl(serverAddress);
  await httpProxyBridge.ensureReady();
  await httpProxyBridge.setTransport(null);
  try {
    await api.initialize(serverAddress);
    isConnected.value = true;
  } catch (error) {
    console.error("[App] Failed to initialize API with address:", error);
    loginComponent.value?.handleConnectionError(error);
  }
};

let initializationCompleted = false;
// the user's role and its sorted scopes at the last completed initialization
let initializedAccess: string | undefined;

// TODO: Remove this migration code in v2.9 release
// Added in: current version
// Can be removed: v2.9
async function migrateLocalStorageToUserPreferences() {
  // Check if migration already done
  if (
    localStorage.getItem("frontend.settings.migrated_to_user_prefs") === "true"
  ) {
    return;
  }

  const { setPreference } = useUserPreferences();
  const settingsToMigrate = ["theme", "language"];

  try {
    for (const key of settingsToMigrate) {
      const value = localStorage.getItem(`frontend.settings.${key}`);
      if (value !== null && !store.currentUser?.preferences?.[key]) {
        // Only migrate if backend doesn't already have a value
        console.log(`[Migration] Migrating ${key} to user preferences:`, value);
        await setPreference(key, value);
      }
    }

    localStorage.setItem("frontend.settings.migrated_to_user_prefs", "true");
    console.log(
      "[Migration] Successfully migrated frontend settings to user preferences",
    );
  } catch (error) {
    console.error("[Migration] Failed to migrate settings:", error);
  }
}

const completeInitialization = async (signedInUser?: User) => {
  // Read the onboarding request before anything can return early: the server's
  // setup flow appends ?onboard=true, and dropping it right away keeps a reload
  // from sending the user back into the wizard. The request for the complete
  // login page has served its purpose too.
  const urlParams = new URLSearchParams(window.location.search);
  const onboardRequested = urlParams.get("onboard") === "true";
  if (onboardRequested || urlParams.has(FULL_LOGIN_PARAM)) {
    urlParams.delete("onboard");
    urlParams.delete(FULL_LOGIN_PARAM);
    const cleanUrl =
      window.location.pathname +
      (urlParams.toString() ? "?" + urlParams.toString() : "") +
      window.location.hash;
    window.history.replaceState({}, "", cleanUrl);
  }

  // Guard against multiple initializations
  if (initializationCompleted || api.serverOutdated) {
    return;
  }

  const serverInfo = api.serverInfo.value;
  if (!serverInfo) {
    console.error("[App] No server info received");
    return;
  }

  // Home Assistant pads its ingress iframe for the device safe area, leaving a
  // strip of its own background we cannot reach from in here. Take that padding
  // over so the app runs to the edge of the screen like it does anywhere else,
  // and ask it to drop its own header and menu while we are at it.
  // Ask before anything else is awaited, so the app lays itself out once.
  // Reconnecting runs this again while the subscription is still standing.
  if (store.isIngressSession && !haState.isSubscribed) {
    subscribeToHAProperties({
      handleSafeArea: true,
      kioskMode: getKioskModePreference(),
    });
  }

  // A session already authenticated at mount has no sign-in result here.
  const userInfo = signedInUser ?? (await api.getCurrentUserInfo());
  if (!userInfo) {
    console.error("[App] No user info received");
    return;
  }
  if (!signedInUser) authManager.setCurrentUser(userInfo);
  store.serverInfo = serverInfo;
  // the roles, with the scopes each grants for the parts of the ui gated on one
  await loadRoles();
  // sharing tells a guest from a member by the role itself, so the role counts too
  const userAccess = [
    userInfo.role,
    ...[...(store.roleScopes[userInfo.role] ?? [])].sort(),
  ].join(" ");
  if (initializedAccess !== undefined && userAccess !== initializedAccess) {
    // Screens read what the role allows once, when they open, so a reconnect
    // that brings another role or other scopes starts the app afresh.
    window.location.reload();
    return;
  }

  const mayOfferPasskey = signedInWithPassword;
  signedInWithPassword = false;
  const isGuestAccessSession = authManager.isGuestAccessSession();
  const isDashboardViewer = authManager.isDashboardViewer();
  const connectionIdentity = getCurrentConnectionIdentity();
  if (!isGuestAccessSession && !isDashboardViewer && connectionIdentity) {
    authManager.bindPersistentToken(connectionIdentity);
  }

  // TODO: Remove this migration code in v2.9 release
  // Migrate localStorage settings to user preferences (one-time migration)
  if (!isGuestAccessSession && !isDashboardViewer) {
    await migrateLocalStorageToUserPreferences();
  }

  if (api.baseUrl) {
    webPlayer.setBaseUrl(api.baseUrl);
  }

  // The server localizes the state it sends, and much of the app reads its
  // strings only once, as it is set up, so the user's language goes first.
  await applyLanguagePreference();

  if (!isGuestAccessSession && !isDashboardViewer) {
    // Full initialization for regular users
    await api.fetchState();
    // Drop persisted filters for providers that are no longer installed.
    await pruneStaleProviderFilters();
    trackLiveSources();
  } else if (isDashboardViewer) {
    console.debug("[App] Dashboard viewer - fetching player/queue state only");
    // Dashboards render live player/queue state, which regular guests don't need
    await api.fetchState();
  } else {
    console.debug("[App] Guest user - skipping regular user initialization");
    await api.fetchProviderManifests();
    await api.fetchProviders();
  }

  // picked up only here, so it outlasts every way to sign in; a guest leaves it
  // for the user who signs in next
  const linkedDeviceCode =
    canLinkSignIns(userInfo) && !onboardingActive.value
      ? takeLinkedDeviceCode()
      : null;

  if (linkedDeviceCode) {
    // what the user came for; the setup, the welcome and the offers wait for the
    // next visit
    void openDeviceSignIn(linkedDeviceCode);
  } else if (
    // a setup the admin paused stays paused when a reconnect runs this again
    (onboardRequested ||
      (serverInfo.onboard_done === false && !setupPaused.value)) &&
    // the wizard sets up every kind of provider
    authManager.hasScope(Scope.CONFIG_PROVIDERS_WRITE)
  ) {
    openOnboarding();
  } else if (isGuestAccessSession) {
    router.push("/guest");
  } else if (isDashboardViewer) {
    // A re-cast to a session that is still authenticated never reaches the login
    // flow, so the url it was launched with is what re-pins it; the stored path
    // only covers a plain reload, whose url no longer carries one.
    const pinnedPath = sanitizeDashboardViewerPath(
      urlParams.get("path") ??
        sessionStorage.getItem(DASHBOARD_VIEWER_PATH_STORAGE_KEY),
    );
    sessionStorage.setItem(DASHBOARD_VIEWER_PATH_STORAGE_KEY, pinnedPath);
    router.replace(pinnedPath);
  } else if (shouldOpenWelcome()) {
    // someone who has just been given an account of their own is welcomed into
    // the app once; everyone else finds the welcome again in the settings,
    // whenever they want it
    openOnboarding();
  } else {
    offerOnboardingSurvey();
    // a reconnect also ends here while the wizard or the welcome is open again from the settings
    if (!onboardingActive.value) {
      if (mayOfferPasskey) void offerPasskey();
      offerSeasonalWrap();
    }
  }
  // Don't push to any route here - let the router handle navigation naturally
  // from the URL hash. The router config already redirects "/" to "/discover"
  api.state.value = ConnectionState.INITIALIZED;
  initializationCompleted = true;
  initializedAccess = userAccess;
  await initializeWebPlayerModeSync();

  // Initialize companion app integration
  if (api.baseUrl) {
    initializeCompanionIntegration(api.baseUrl);
  }

  // Helper function to show server state notifications
  let startingToastId: string | number | undefined;
  const showServerStateToast = (status: CoreState | undefined) => {
    // Dismiss the starting toast if server is now running
    if (status === CoreState.RUNNING && startingToastId) {
      toast.dismiss(startingToastId);
      startingToastId = undefined;
      return;
    }

    if (status && status !== CoreState.RUNNING) {
      const { t } = i18n.global;
      if (status === CoreState.STARTING) {
        // Dismiss any existing starting toast before showing a new one
        if (startingToastId) {
          toast.dismiss(startingToastId);
        }
        startingToastId = toast.info(t("server_state.starting"), {
          duration: Infinity,
        });
      } else if (status === CoreState.STOPPING) {
        toast.warning(t("server_state.stopping"), { duration: 5000 });
      } else if (status === CoreState.STOPPED) {
        toast.warning(t("server_state.stopped"), { duration: 5000 });
      }
    }
  };

  // Check initial server state
  const initialStatus = api.serverInfo.value?.status;
  showServerStateToast(initialStatus);

  // Subscribe to core state updates to show notifications
  api.subscribe(
    EventType.CORE_STATE_UPDATED,
    (event: { data: { status: CoreState } }) => {
      showServerStateToast(event.data?.status);
    },
  );
};

onMounted(async () => {
  initGlobalShortcutsSync();

  applyForceMobileLayout();
  subscribeToDeviceSetting(FORCE_MOBILE_LAYOUT, applyForceMobileLayout);
  applyBrowserMediaControlsEnabled();
  subscribeToDeviceSetting(
    BROWSER_MEDIA_CONTROLS,
    applyBrowserMediaControlsEnabled,
  );

  setTheme();

  // Watch for user data changes and reapply theme/language
  watch(
    () => store.currentUser,
    (newUser) => {
      if (newUser) {
        setTheme();
        void applyLanguagePreference();
      }
    },
  );

  // the theme follows its preference as soon as that changes
  watch(
    () => store.currentUser?.preferences?.theme,
    () => setTheme(),
  );

  // screen readers pick their voice from the document language
  watch(
    () => i18n.global.locale.value,
    (locale) => {
      document.documentElement.lang = canonicalizeLocale(locale as string);
    },
    { immediate: true },
  );

  // Push UI locale changes to the server so server-provided strings (config labels, media/folder
  // names, provider descriptions) re-localize. Initial/reconnect locale is sent from the api on
  // ServerInfo; this catches later changes (language preference applied, manual switch).
  watch(
    () => i18n.global.locale.value,
    async (locale) => {
      try {
        await api.setLocale(locale as string);
        if (
          api.state.value === ConnectionState.AUTHENTICATED &&
          !authManager.isGuestAccessSession()
        ) {
          await api.fetchState();
        }
      } catch {
        // best-effort: a failed locale push / refresh shouldn't break the UI
      }
    },
  );
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", setTheme);

  // captured, as a toast keeps its clicks from reaching the window
  window.addEventListener("click", interactedHandler, { capture: true });

  let recoveringToastId: string | number | undefined;
  watch(recovering, (isRecovering) => {
    if (isRecovering) {
      const { t } = i18n.global;
      recoveringToastId = toast.loading(
        t(
          "login.reconnecting_message",
          "Attempting to reconnect to the server...",
        ),
        { duration: Infinity },
      );
    } else if (recoveringToastId) {
      toast.dismiss(recoveringToastId);
      recoveringToastId = undefined;
    }
  });

  watch(
    () => api.state.value,
    async (newState, oldState) => {
      // Re-authenticate on reconnection (not initial connection - Login.vue handles that)
      if (
        newState === ConnectionState.CONNECTED &&
        oldState === ConnectionState.RECONNECTING
      ) {
        // Reset initialization flag to allow re-initialization after reconnection
        initializationCompleted = false;

        if (store.isIngressSession) {
          // In Ingress mode, authentication happens via HA proxy headers
          try {
            const user = await api.getCurrentUserInfo();
            if (user) {
              publishAuthenticated(user);
            } else {
              api.requireAuthentication();
            }
          } catch (error) {
            console.error("[App] Ingress re-authentication failed:", error);
            api.requireAuthentication();
          }
        } else {
          // Normal mode: use token authentication
          const storedToken = authManager.getTokenFor(
            getCurrentConnectionIdentity(),
          );

          if (storedToken) {
            try {
              const result = await api.authenticateWithToken(storedToken);
              if (result.user) {
                publishAuthenticated(result.user);
              }
            } catch (error) {
              console.error(
                "[App] Re-authentication after reconnect failed:",
                error,
              );
              if (!handleEndedGuestSession()) {
                api.requireAuthentication();
              }
            }
          } else {
            api.requireAuthentication();
          }
        }
      }

      if (newState === ConnectionState.AUTHENTICATED) {
        await completeInitialization(store.currentUser);
      }
    },
  );

  if (
    api.serverInfo.value &&
    api.state.value === ConnectionState.AUTHENTICATED
  ) {
    await completeInitialization();
  }

  // Re-prune when the provider set changes at runtime.
  api.subscribe(EventType.PROVIDERS_UPDATED, async () => {
    if (authManager.isGuestAccessSession() || authManager.isDashboardViewer()) {
      return;
    }
    // The server rewrites the sidebar shortcuts held on the user when a provider is removed.
    // Refresh before pruning, which saves preferences and would write the old set back.
    // Without a fresh user there is nothing safe to prune against, so leave it for next time.
    const refreshed = await refreshCurrentUser();
    if (!refreshed) {
      return;
    }
    // the prune takes a turn of its own, so it is never started from inside one
    await pruneStaleProviderFilters();
  });

  // every save sends the whole preference set, so a copy another tab or device of
  // this user has since changed would write that change off again
  api.subscribe(EventType.USER_UPDATED, () => refreshCurrentUser());
});

onUnmounted(() => {
  unsubscribeFromHAProperties();
});

function applyForceMobileLayout() {
  store.forceMobileLayout = readDeviceSetting(FORCE_MOBILE_LAYOUT) === "true";
}

/** Switch to the language the user picked, if any. */
function applyLanguagePreference(): Promise<void> {
  // TODO: Remove localStorage fallback once migration period is over (language moved to user preferences)
  const language =
    (store.currentUser?.preferences?.language as string | undefined) ||
    localStorage.getItem("frontend.settings.language") ||
    "auto";
  if (language === "auto") return Promise.resolve();
  return switchLocale(resolveLocale(language, AVAILABLE_LOCALES));
}

/** Publish the verified user before the authentication watcher runs. */
function publishAuthenticated(user: User) {
  authManager.setCurrentUser(user);
  api.state.value = ConnectionState.AUTHENTICATED;
}
</script>

<style scoped>
/* Sits where Home Assistant's own menu button would be. Pinned to the viewport,
   so it owns the device insets rather than inheriting a parent's padding. */
.ha-escape-button {
  position: fixed;
  top: calc(var(--device-inset-top, 0px) + 0.75rem);
  left: calc(var(--device-inset-left, 0px) + 0.75rem);
  z-index: 1000;
}
</style>
