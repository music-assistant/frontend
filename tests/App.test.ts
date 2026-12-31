// Imported once, outside any test: evaluating the app graph is the expensive
// part, and the import phase is not on a test's clock.
import App from "@/App.vue";
import {
  EventType,
  UserRole,
  type Role,
  type User,
} from "@/plugins/api/interfaces";
import {
  leaveFirstRunSetup,
  useFirstRunSetup,
} from "@/composables/useFirstRunSetup";
import { isDark } from "@/composables/useThemePreference";
import { saveDeviceSetting } from "@/helpers/device_settings";
import { DASHBOARD_VIEWER_PATH_STORAGE_KEY } from "@/helpers/guest_session";
import type { MusicAssistantApi } from "@/plugins/api";
import { flushPromises, shallowMount, type VueWrapper } from "@vue/test-utils";
import { nextTick, reactive, watch } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "vue-sonner";
import { role } from "./fixtures/role";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "./fixtures/scopes";
import { user } from "./fixtures/user";

const {
  apiMock,
  authManagerMock,
  guestType,
  i18nMock,
  haStateMock,
  mockInitializeCompanionIntegration,
  mockInitializeWebPlayerModeSync,
  mockSubscribeToHAProperties,
  mockGetKioskModePreference,
  mockProxyEnsureReady,
  mockProxySetTransport,
  mockPruneStaleProviderFilters,
  mockRefreshCurrentUser,
  mockRememberCurrentRemoteConnection,
  mockRememberKnownServer,
  mockTrackLiveSources,
  mockOnboardingOpen,
  mockOfferPasskey,
  mockOpenDeviceSignIn,
  mockOfferSeasonalWrap,
  onboardingActive,
  onboardingPaused,
  mockRouterPush,
  mockRouterReplace,
  mockSetPreference,
  mockSwitchLocale,
  proxyState,
  routeState,
  storeMock,
  webPlayerMock,
} = vi.hoisted(() => {
  const guestType = { value: null as "party" | "music_quiz" | null };
  const apiMock = {
    authenticateWithToken: vi.fn<MusicAssistantApi["authenticateWithToken"]>(),
    baseUrl: "http://music-assistant.test",
    fetchState: vi.fn<MusicAssistantApi["fetchState"]>(),
    fetchProviderManifests:
      vi.fn<MusicAssistantApi["fetchProviderManifests"]>(),
    fetchProviders: vi.fn<MusicAssistantApi["fetchProviders"]>(),
    getCurrentUserInfo: vi.fn<MusicAssistantApi["getCurrentUserInfo"]>(),
    getLibraryAlbumsCount: vi.fn<MusicAssistantApi["getLibraryAlbumsCount"]>(),
    getLibraryArtistsCount:
      vi.fn<MusicAssistantApi["getLibraryArtistsCount"]>(),
    getLibraryAudiobooksCount:
      vi.fn<MusicAssistantApi["getLibraryAudiobooksCount"]>(),
    getLibraryPlaylistsCount:
      vi.fn<MusicAssistantApi["getLibraryPlaylistsCount"]>(),
    getLibraryPodcastsCount:
      vi.fn<MusicAssistantApi["getLibraryPodcastsCount"]>(),
    getLibraryRadiosCount: vi.fn<MusicAssistantApi["getLibraryRadiosCount"]>(),
    getLibraryTracksCount: vi.fn<MusicAssistantApi["getLibraryTracksCount"]>(),
    getProviderConfigs: vi.fn<MusicAssistantApi["getProviderConfigs"]>(),
    getRoles: vi.fn<MusicAssistantApi["getRoles"]>(),
    initialize: vi.fn<MusicAssistantApi["initialize"]>(),
    loginWithCredentials: vi.fn<MusicAssistantApi["loginWithCredentials"]>(),
    isRemoteConnection: { value: false },
    requireAuthentication: vi.fn<MusicAssistantApi["requireAuthentication"]>(),
    serverOutdated: false,
    serverInfo: {
      value: {
        onboard_done: true,
        server_id: "server-id",
        status: "running",
      },
    },
    setLocale: vi.fn<MusicAssistantApi["setLocale"]>(),
    state: { value: "authenticated" },
    subscribe: vi.fn(),
  };
  const authManagerMock = {
    bindPersistentToken: vi.fn(),
    clearGuestSession: vi.fn(),
    endRejectedGuestSession: vi.fn(),
    getToken: vi.fn(),
    getTokenFor: vi.fn(),
    guestSessionKind: vi.fn(),
    hasScope: vi.fn(),
    isDashboardViewer: vi.fn(),
    isGuestSessionToken: vi.fn(),
    isGuestAccessSession: vi.fn(),
    isMusicQuizGuest: vi.fn(),
    isPartyGuest: vi.fn(),
    returnToFullApp: vi.fn(),
    setBaseUrl: vi.fn(),
    setCurrentUser: vi.fn(),
    setToken: vi.fn(),
  };

  return {
    apiMock,
    authManagerMock,
    guestType,
    i18nMock: {
      global: {
        locale: { value: "en" },
        t: (key: string) => key,
      },
    },
    haStateMock: { isSubscribed: false, kioskModeEnabled: false },
    mockInitializeCompanionIntegration: vi.fn(),
    mockInitializeWebPlayerModeSync: vi.fn(),
    mockSubscribeToHAProperties: vi.fn(),
    mockGetKioskModePreference: vi.fn(() => true),
    mockProxyEnsureReady: vi.fn(),
    mockProxySetTransport: vi.fn(),
    mockPruneStaleProviderFilters: vi.fn(),
    mockRefreshCurrentUser: vi.fn(),
    mockRememberCurrentRemoteConnection: vi.fn(),
    mockRememberKnownServer: vi.fn(),
    mockTrackLiveSources: vi.fn(),
    mockOnboardingOpen: vi.fn(),
    mockOfferPasskey: vi.fn(),
    mockOpenDeviceSignIn: vi.fn(),
    mockOfferSeasonalWrap: vi.fn(),
    // whether the wizard or the welcome is on screen
    onboardingActive: { value: false },
    // whether the admin paused the setup, which a reconnect leaves paused
    onboardingPaused: { value: false },
    mockRouterPush: vi.fn(),
    mockRouterReplace: vi.fn(),
    mockSetPreference: vi.fn(),
    mockSwitchLocale: vi.fn<(locale: string) => Promise<void>>(),
    proxyState: { isReady: { value: true } },
    routeState: {
      current: null as { meta: Record<string, unknown> } | null,
    },
    storeMock: {
      currentUser: undefined as
        | {
            created_at?: string;
            preferences?: Record<string, unknown>;
            role: string;
            user_id: string;
            username: string;
          }
        | undefined,
      activePlayer: undefined as
        { current_media?: { title?: string; artist?: string } } | undefined,
      forceMobileLayout: false,
      isIngressSession: false,
      roles: [] as Role[],
      roleScopes: {} as Record<string, string[]>,
      serverInfo: undefined as unknown,
    },
    webPlayerMock: {
      audioSource: "disabled",
      browserControlsMode: "active_player",
      interacted: false,
      player_id: null as string | null,
      setBaseUrl: vi.fn(),
      setInteracted: vi.fn(),
      tabMode: "disabled",
    },
  };
});

vi.mock("@/plugins/api", async () => {
  // App.vue watches api.state, so the mock has to carry a real ref: assignments
  // to a plain { value } would never reach the watcher.
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  apiMock.state = ref(apiMock.state.value);
  return {
    api: apiMock,
    ConnectionState: {
      AUTHENTICATED: "authenticated",
      CONNECTED: "connected",
      DISCONNECTED: "disconnected",
      INITIALIZED: "initialized",
      RECONNECTING: "reconnecting",
    },
    default: apiMock,
  };
});

vi.mock("@/plugins/auth", () => ({
  authManager: authManagerMock,
  default: authManagerMock,
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

vi.mock("@/helpers/connection_identity", () => ({
  createLocalConnectionIdentity: () => "local:http://music-assistant.test",
  createRemoteConnectionIdentity: () => "remote:REMOTE",
}));

vi.mock("@/helpers/known_servers", () => ({
  rememberKnownServer: mockRememberKnownServer,
}));

vi.mock("@/composables/userPreferences", () => ({
  pruneStaleProviderFilters: mockPruneStaleProviderFilters,
  refreshCurrentUser: mockRefreshCurrentUser,
  useUserPreferences: () => ({
    setPreference: mockSetPreference,
  }),
}));

vi.mock("@/composables/useLiveSources", () => ({
  trackLiveSources: mockTrackLiveSources,
}));

vi.mock("@/composables/useShortcuts", () => ({
  initGlobalShortcutsSync: vi.fn(),
}));

vi.mock("@/composables/useDeviceSignIn", () => ({
  openDeviceSignIn: mockOpenDeviceSignIn,
}));

vi.mock("@/composables/usePasskeyOffer", () => ({
  offerPasskey: mockOfferPasskey,
}));

vi.mock("@/composables/useSeasonalWrap", () => ({
  offerSeasonalWrap: mockOfferSeasonalWrap,
}));

vi.mock("@/composables/useOnboarding", () => ({
  useOnboarding: () => ({
    open: mockOnboardingOpen,
    paused: onboardingPaused,
    active: onboardingActive,
  }),
}));

vi.mock("@/plugins/web_player", () => ({
  initializeWebPlayerModeSync: mockInitializeWebPlayerModeSync,
  isPlaybackMode: (mode: string) =>
    mode === "sendspin_only" || mode === "sendspin_with_controls",
  webPlayer: webPlayerMock,
  WebPlayerMode: {
    CONTROLS_ONLY: "controls_only",
    SENDSPIN_ONLY: "sendspin_only",
    SENDSPIN_WITH_CONTROLS: "sendspin_with_controls",
  },
}));

vi.mock("@/plugins/companion", () => ({
  initializeCompanionIntegration: mockInitializeCompanionIntegration,
}));

vi.mock("@/plugins/homeassistant", () => ({
  haState: haStateMock,
  subscribeToHAProperties: mockSubscribeToHAProperties,
  unsubscribeFromHAProperties: vi.fn(),
  getKioskModePreference: mockGetKioskModePreference,
}));

vi.mock("@/plugins/remote", () => ({
  remoteConnectionManager: {
    currentRemoteId: { value: "the-remote-id" as string | null },
    rememberCurrentRemoteConnection: mockRememberCurrentRemoteConnection,
    setAuthenticated: vi.fn(),
  },
}));

vi.mock("@/plugins/remote/http-proxy", async () => {
  // showMainApp reads this, so the mock has to carry a real ref: the gate only
  // re-evaluates once the service worker reports ready if the read is tracked.
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  proxyState.isReady = ref(proxyState.isReady.value);
  return {
    httpProxyBridge: {
      ensureReady: mockProxyEnsureReady,
      isReady: proxyState.isReady,
      setTransport: mockProxySetTransport,
    },
  };
});

vi.mock("@/plugins/i18n", async () => {
  // App.vue watches the UI locale to push it to the server, so the mock has to
  // carry a real ref: assignments to a plain { value } never reach the watcher.
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  i18nMock.global.locale = ref(i18nMock.global.locale.value);
  return {
    i18n: i18nMock,
    AVAILABLE_LOCALES: ["en", "nl"],
    canonicalizeLocale: (locale: string) => locale.replaceAll("_", "-"),
    resolveLocale: (locale: string) => locale,
    switchLocale: mockSwitchLocale,
  };
});

vi.mock("@vueuse/core", () => ({
  useColorMode: () => ({ value: "auto" }),
}));

vi.mock("vuetify", () => ({
  useTheme: () => ({
    change: vi.fn(),
    themes: {
      value: {
        light: { colors: { background: "#f5f5f5" } },
        dark: { colors: { background: "#181818" } },
      },
    },
  }),
}));

vi.mock("vue-router", async () => {
  const { shallowReactive } =
    await vi.importActual<typeof import("vue")>("vue");
  routeState.current = shallowReactive({ meta: {} });
  return {
    useRoute: () => routeState.current,
    useRouter: () => ({
      push: mockRouterPush,
      replace: mockRouterReplace,
    }),
  };
});

vi.mock("vue-sonner", () => ({
  toast: {
    dismiss: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(() => 1),
    warning: vi.fn(),
  },
}));

vi.mock("@/components/ui/sonner", () => ({
  Toaster: { template: "<div />" },
}));

vi.mock("@/components/SendspinPlayer.vue", () => ({
  default: { name: "SendspinPlayer", template: "<div />" },
}));

vi.mock("@/layouts/default/PlayerOSD/PlayerBrowserMediaControls.vue", () => ({
  default: { name: "PlayerBrowserMediaControls", template: "<div />" },
}));

vi.mock("@/views/Login.vue", () => ({
  default: {
    name: "Login",
    emits: ["authenticated"],
    template: "<div />",
  },
}));

let wrapper: VueWrapper | undefined;

describe("App initialization", () => {
  beforeEach(() => {
    // Resets implementations as well as call history: a return value or
    // rejection one test installs must not leak into the next. The defaults
    // below are the only source of mock behavior, so test order can't matter.
    vi.resetAllMocks();
    vi.resetModules();
    guestType.value = null;
    onboardingPaused.value = false;
    onboardingActive.value = false;
    i18nMock.global.locale.value = "en";
    apiMock.state.value = "authenticated";
    apiMock.isRemoteConnection.value = false;
    apiMock.serverOutdated = false;
    proxyState.isReady.value = true;
    apiMock.serverInfo.value = {
      onboard_done: true,
      server_id: "server-id",
      status: "running",
    };
    apiMock.authenticateWithToken.mockResolvedValue({ user: user() });
    apiMock.setLocale.mockResolvedValue(undefined);
    apiMock.subscribe.mockReturnValue(() => {});
    apiMock.getCurrentUserInfo.mockResolvedValue(
      user({
        role: UserRole.USER,
        user_id: "user-id",
        username: "regular-user",
      }),
    );
    apiMock.fetchState.mockResolvedValue(undefined);
    apiMock.fetchProviderManifests.mockResolvedValue(undefined);
    apiMock.fetchProviders.mockResolvedValue(undefined);
    apiMock.initialize.mockResolvedValue(undefined);
    apiMock.setLocale.mockResolvedValue(undefined);
    mockInitializeWebPlayerModeSync.mockResolvedValue(undefined);
    mockProxyEnsureReady.mockResolvedValue(undefined);
    mockProxySetTransport.mockResolvedValue(undefined);
    mockPruneStaleProviderFilters.mockResolvedValue(undefined);
    mockRefreshCurrentUser.mockResolvedValue(true);
    mockSwitchLocale.mockImplementation(async (locale) => {
      i18nMock.global.locale.value = locale;
    });
    apiMock.getRoles.mockResolvedValue([]);
    haStateMock.isSubscribed = false;
    haStateMock.kioskModeEnabled = false;
    mockGetKioskModePreference.mockReturnValue(true);
    storeMock.currentUser = undefined;
    storeMock.activePlayer = undefined;
    storeMock.isIngressSession = false;
    webPlayerMock.audioSource = "disabled";
    webPlayerMock.browserControlsMode = "active_player";
    webPlayerMock.interacted = false;
    webPlayerMock.player_id = null;
    webPlayerMock.tabMode = "disabled";
    if (routeState.current) routeState.current.meta = {};
    vi.stubGlobal("localStorage", createStorage());
    vi.stubGlobal("sessionStorage", createStorage());
    authManagerMock.getToken.mockReturnValue(null);
    authManagerMock.getTokenFor.mockImplementation(() =>
      authManagerMock.getToken(),
    );
    authManagerMock.setCurrentUser.mockImplementation((currentUser) => {
      storeMock.currentUser = currentUser;
    });
    authManagerMock.guestSessionKind.mockImplementation(() => guestType.value);
    authManagerMock.isDashboardViewer.mockReturnValue(false);
    authManagerMock.isGuestAccessSession.mockImplementation(
      () => guestType.value !== null,
    );
    authManagerMock.isMusicQuizGuest.mockImplementation(
      () => guestType.value === "music_quiz",
    );
    authManagerMock.isPartyGuest.mockImplementation(
      () => guestType.value === "party",
    );
    authManagerMock.endRejectedGuestSession.mockImplementation(() => {
      const kind = authManagerMock.guestSessionKind();
      if (!kind) return { outcome: "no-guest-session" };
      authManagerMock.clearGuestSession();
      if (authManagerMock.getToken()) {
        authManagerMock.returnToFullApp();
        return { outcome: "own-session-restored" };
      }
      sessionStorage.setItem("ma_guest_session_ended", kind);
      return { outcome: "ended", kind };
    });
    localStorage.setItem("frontend.settings.theme", "dark");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockReturnValue({
        addEventListener: vi.fn(),
        // The theme composable keeps its "auto" listener in module state for
        // the whole file, so a later mount on a fixed theme unregisters it
        // against the MediaQueryList an earlier test handed out.
        removeEventListener: vi.fn(),
        matches: false,
      }),
    });
    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: undefined,
    });
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each(["party", "music_quiz"] as const)(
    "avoids regular-user commands for a %s guest while initializing audio",
    async (type) => {
      guestType.value = type;
      apiMock.getCurrentUserInfo.mockResolvedValue(
        user({
          role: UserRole.GUEST,
          user_id: "guest-id",
          username: type === "party" ? "party_guest" : "music_quiz_guest",
        }),
      );

      wrapper = await mountApp();

      expect(apiMock.getCurrentUserInfo).toHaveBeenCalledOnce();
      expect(mockSetPreference).not.toHaveBeenCalled();
      expect(apiMock.fetchState).not.toHaveBeenCalled();
      expect(mockPruneStaleProviderFilters).not.toHaveBeenCalled();
      expect(mockRememberCurrentRemoteConnection).not.toHaveBeenCalled();
      expect(apiMock.getProviderConfigs).not.toHaveBeenCalled();
      expect(apiMock.fetchProviderManifests).toHaveBeenCalledOnce();
      expect(apiMock.fetchProviders).toHaveBeenCalledOnce();
      expectLibraryCountsNotCalled();
      expect(mockTrackLiveSources).not.toHaveBeenCalled();
      expect(webPlayerMock.setBaseUrl).toHaveBeenCalledWith(apiMock.baseUrl);
      expect(mockInitializeWebPlayerModeSync).toHaveBeenCalledOnce();
      expect(mockRouterPush).toHaveBeenCalledWith("/guest");

      await signalEvent(EventType.PROVIDERS_UPDATED);
      expect(apiMock.getProviderConfigs).not.toHaveBeenCalled();
      expect(mockPruneStaleProviderFilters).not.toHaveBeenCalled();
    },
  );

  it("asks to update an outdated server instead of starting the app", async () => {
    apiMock.serverOutdated = true;

    wrapper = mountAppWithoutSettling();
    await flushPromises();

    expect(wrapper.findComponent({ name: "ServerOutdated" }).exists()).toBe(
      true,
    );
    expect(wrapper.findComponent({ name: "Login" }).exists()).toBe(false);
    expect(apiMock.getCurrentUserInfo).not.toHaveBeenCalled();
    expect(apiMock.state.value).toBe("authenticated");
  });

  it("follows the force mobile layout setting without a reload", async () => {
    wrapper = await mountApp();
    expect(storeMock.forceMobileLayout).toBe(false);

    saveDeviceSetting("force_mobile_layout", "true");
    expect(storeMock.forceMobileLayout).toBe(true);

    saveDeviceSetting("force_mobile_layout", null);
    expect(storeMock.forceMobileLayout).toBe(false);
  });

  it("counts a first click that never reaches the window, like one on a toast", async () => {
    wrapper = await mountApp();
    const stopped = document.createElement("button");
    stopped.addEventListener("click", (event) => event.stopPropagation());
    document.body.append(stopped);

    stopped.click();
    stopped.remove();

    expect(webPlayerMock.setInteracted).toHaveBeenCalled();
  });

  it("tells screen readers the language the interface is in", async () => {
    wrapper = await mountApp();
    expect(document.documentElement.lang).toBe("en");

    i18nMock.global.locale.value = "pt_BR";
    await nextTick();

    expect(document.documentElement.lang).toBe("pt-BR");
  });

  it("shows a theme picked for the account without a reload", async () => {
    // the preferences are written through the reactive account, as the store
    // hands it out
    const account = reactive(user({ preferences: { theme: "light" } }));
    storeMock.currentUser = account;
    wrapper = await mountApp();
    expect(isDark.value).toBe(false);

    account.preferences = { theme: "dark" };
    await nextTick();

    expect(isDark.value).toBe(true);
  });

  describe("onboarding", () => {
    let originalUrl: string;

    beforeEach(() => {
      originalUrl = window.location.href;
    });

    // the trigger rewrites the address bar, so hand it back as it was found
    afterEach(() => {
      window.history.replaceState({}, "", originalUrl);
      sessionStorage.removeItem(DASHBOARD_VIEWER_PATH_STORAGE_KEY);
    });

    const asAdmin = () => {
      apiMock.getCurrentUserInfo.mockResolvedValue(
        user({
          role: UserRole.ADMIN,
          user_id: "admin-id",
          username: "admin",
        }),
      );
      authManagerMock.hasScope.mockImplementation(
        scopeChecker(BUILTIN_ROLE_SCOPES.admin),
      );
    };

    it("opens the wizard for an admin on a server that has not been set up", async () => {
      asAdmin();
      apiMock.serverInfo.value.onboard_done = false;

      wrapper = await mountApp();

      expect(mockOnboardingOpen).toHaveBeenCalled();
    });

    it.each([
      ["a member", BUILTIN_ROLE_SCOPES.user],
      ["a guest", BUILTIN_ROLE_SCOPES.guest],
    ])(
      "leaves %s alone on a server that has not been set up",
      async (_role, scopes) => {
        authManagerMock.hasScope.mockImplementation(scopeChecker(scopes));
        apiMock.serverInfo.value.onboard_done = false;

        wrapper = await mountApp();

        expect(mockOnboardingOpen).not.toHaveBeenCalled();
      },
    );

    it("leaves a setup the admin paused alone when it runs again", async () => {
      asAdmin();
      apiMock.serverInfo.value.onboard_done = false;
      onboardingPaused.value = true;

      wrapper = await mountApp();

      expect(mockOnboardingOpen).not.toHaveBeenCalled();
    });

    it("stays out of the way once the server is set up", async () => {
      asAdmin();

      wrapper = await mountApp();

      expect(mockOnboardingOpen).not.toHaveBeenCalled();
    });

    it("opens the wizard when the server's setup flow asks for it, and drops the parameter", async () => {
      asAdmin();
      window.history.replaceState({}, "", "/?onboard=true");

      wrapper = await mountApp();

      expect(mockOnboardingOpen).toHaveBeenCalled();
      expect(window.location.search).not.toContain("onboard");
    });

    /** Someone who has just been given an account of their own. */
    const asNewMember = (overrides: Partial<User> = {}) => {
      apiMock.getCurrentUserInfo.mockResolvedValue(
        user({
          role: UserRole.USER,
          user_id: "sam-id",
          username: "sam",
          created_at: new Date().toISOString(),
          ...overrides,
        }),
      );
      authManagerMock.hasScope.mockImplementation(
        scopeChecker(BUILTIN_ROLE_SCOPES.user),
      );
    };

    it("drops the request for the complete login page once signed in", async () => {
      window.history.replaceState({}, "", "/?local=1&theme=dark#/albums");

      wrapper = await mountApp();

      expect(window.location.search).toBe("?theme=dark");
      expect(window.location.hash).toBe("#/albums");
    });

    it("welcomes a member who has just been given an account", async () => {
      asNewMember();

      wrapper = await mountApp();

      expect(mockOnboardingOpen).toHaveBeenCalled();
    });

    it("welcomes a member once, and never again", async () => {
      asNewMember({
        preferences: { "onboarding.welcome": "2026-01-02T03:04:05Z" },
      });

      wrapper = await mountApp();

      expect(mockOnboardingOpen).not.toHaveBeenCalled();
    });

    it("leaves a member who has had the account a while to find it", async () => {
      // the welcome is an interruption worth making for someone who just
      // arrived; anyone else has the sidebar and the settings for it
      asNewMember({ created_at: "2024-01-01T00:00:00Z" });

      wrapper = await mountApp();

      expect(mockOnboardingOpen).not.toHaveBeenCalled();
    });

    it("never welcomes a guest, who is only passing through", async () => {
      asNewMember({ role: UserRole.GUEST });
      authManagerMock.hasScope.mockImplementation(
        scopeChecker(BUILTIN_ROLE_SCOPES.guest),
      );

      wrapper = await mountApp();

      expect(mockOnboardingOpen).not.toHaveBeenCalled();
    });

    it("leaves a guest session on its own screen", async () => {
      // the account behind a party session would be welcomed on a session of
      // its own; a guest session is not that session
      asNewMember();
      guestType.value = "party";

      wrapper = await mountApp();

      expect(mockRouterPush).toHaveBeenCalledWith("/guest");
      expect(mockOnboardingOpen).not.toHaveBeenCalled();
    });

    it("leaves a dashboard viewer pinned to its own screen", async () => {
      asNewMember();
      authManagerMock.isDashboardViewer.mockReturnValue(true);
      sessionStorage.setItem(DASHBOARD_VIEWER_PATH_STORAGE_KEY, "/now-playing");

      wrapper = await mountApp();

      // a wall-mounted tablet has nobody in front of it to welcome
      expect(mockRouterReplace).toHaveBeenCalledWith("/now-playing");
      expect(mockRouterPush).not.toHaveBeenCalled();
    });

    it("re-pins a recast dashboard viewer to the url it was launched with", async () => {
      // a recast to a still authenticated session skips the login flow, and
      // the viewer key rotates with every cast
      const launched = "/now-playing?dashboard_id=d1&viewer_key=new";
      asNewMember();
      authManagerMock.isDashboardViewer.mockReturnValue(true);
      sessionStorage.setItem(
        DASHBOARD_VIEWER_PATH_STORAGE_KEY,
        "/now-playing?dashboard_id=d1&viewer_key=old",
      );
      window.history.replaceState(
        {},
        "",
        `/?path=${encodeURIComponent(launched)}`,
      );

      wrapper = await mountApp();

      expect(mockRouterReplace).toHaveBeenCalledWith(launched);
      expect(sessionStorage.getItem(DASHBOARD_VIEWER_PATH_STORAGE_KEY)).toBe(
        launched,
      );
    });

    // a member welcomed long ago, so only the session kind can keep the wrap away
    const asSettledMember = () =>
      asNewMember({ created_at: "2024-01-01T00:00:00Z" });

    it("offers the seasonal wrap to a member with nothing else to show, before the wrap is asked for", async () => {
      asSettledMember();
      // the wrap is asked for once the api is initialized
      let stateWhenOffered: string | undefined;
      mockOfferSeasonalWrap.mockImplementation(() => {
        stateWhenOffered = apiMock.state.value;
      });

      wrapper = await mountApp();

      expect(stateWhenOffered).toBe("authenticated");
    });

    it.each([
      [
        "when the wizard opens",
        () => {
          asAdmin();
          apiMock.serverInfo.value.onboard_done = false;
        },
      ],
      ["when the welcome opens", () => asNewMember()],
      [
        "in a guest session",
        () => {
          asSettledMember();
          guestType.value = "party";
        },
      ],
      [
        "to a dashboard viewer",
        () => {
          asSettledMember();
          authManagerMock.isDashboardViewer.mockReturnValue(true);
        },
      ],
      [
        "while the wizard or the welcome is open again from the settings",
        () => {
          asSettledMember();
          onboardingActive.value = true;
        },
      ],
    ])("does not offer the seasonal wrap %s", async (_case, arrange) => {
      arrange();

      wrapper = await mountApp();

      expect(mockOfferSeasonalWrap).not.toHaveBeenCalled();
    });

    describe("on a fresh server's first run", () => {
      // the first run is a page load's; hand the next test a plain one
      afterEach(() => leaveFirstRunSetup());

      /** The app as the server's setup page loads it, nothing connected. */
      function mountFirstRun(search = "") {
        window.history.replaceState({}, "", `/setup${search}`);
        apiMock.state.value = "disconnected";
        return mountAppWithoutSettling();
      }

      it("opens the setup wizard before anything can sign in", async () => {
        wrapper = mountFirstRun("?return_url=musicassistant%3A%2F%2Fauth");
        await flushPromises();

        expect(mockOnboardingOpen).toHaveBeenCalled();
        expect(
          wrapper.findComponent({ name: "OnboardingDialog" }).exists(),
        ).toBe(true);
        // the sign-in waits for the account the wizard makes
        expect(wrapper.findComponent({ name: "Login" }).exists()).toBe(false);
        expect(apiMock.initialize).not.toHaveBeenCalled();
        // the app runs from the server's own path from here on, the client's
        // hand-back still in the query for a reload to find
        expect(window.location.pathname).toBe("/");
        expect(window.location.search).toBe(
          "?return_url=musicassistant%3A%2F%2Fauth",
        );
      });

      it("starts the sign-in once the account is there, out of sight", async () => {
        wrapper = mountFirstRun();
        await flushPromises();
        vi.stubGlobal(
          "fetch",
          vi.fn(
            async () =>
              new Response(
                JSON.stringify({ success: true, token: "admin-token" }),
                { status: 200 },
              ),
          ),
        );

        await useFirstRunSetup().createAccount({
          username: "admin",
          password: "correct horse battery",
          displayName: "",
        });
        await flushPromises();

        expect(authManagerMock.setToken).toHaveBeenCalledWith("admin-token");
        // the sign-in runs behind the wizard, which stays where it is
        const login = wrapper.findComponent({ name: "Login" });
        expect(login.exists()).toBe(true);
        expect((login.element as HTMLElement).style.display).toBe("none");
        expect(
          wrapper.findComponent({ name: "OnboardingDialog" }).exists(),
        ).toBe(true);
      });
    });
  });

  it("keeps full initialization for regular users", async () => {
    const userRole = role({
      role_id: "user",
      name: "User",
      scopes: ["library.read"],
      builtin: true,
    });
    apiMock.getRoles.mockResolvedValue([userRole]);

    wrapper = await mountApp();

    expect(mockSetPreference).toHaveBeenCalledWith("theme", "dark");
    expect(storeMock.roles).toEqual([userRole]);
    expect(storeMock.roleScopes).toEqual({ user: ["library.read"] });
    expect(apiMock.fetchState).toHaveBeenCalledOnce();
    expect(apiMock.fetchProviderManifests).not.toHaveBeenCalled();
    expect(apiMock.fetchProviders).not.toHaveBeenCalled();
    expect(mockPruneStaleProviderFilters).toHaveBeenCalledOnce();
    expectLibraryCountsNotCalled();
    expect(mockTrackLiveSources).toHaveBeenCalledOnce();
    expect(mockInitializeWebPlayerModeSync).toHaveBeenCalledOnce();
    expectStartupDataRequestedBeforeReveal();
  });

  it("refreshes the user before pruning when the provider set changes", async () => {
    wrapper = await mountApp();
    mockPruneStaleProviderFilters.mockClear();
    const refresh = createDeferred<boolean>();
    mockRefreshCurrentUser.mockReturnValueOnce(refresh.promise);

    const updated = signalEvent(EventType.PROVIDERS_UPDATED);
    await flushPromises();

    // the server rewrites the sidebar shortcuts when a provider is removed, so a
    // prune before the refresh is in would write the old ones back
    expect(mockRefreshCurrentUser).toHaveBeenCalledOnce();
    expect(mockPruneStaleProviderFilters).not.toHaveBeenCalled();

    refresh.resolve(true);
    await updated;

    expect(mockPruneStaleProviderFilters).toHaveBeenCalledOnce();
  });

  it("leaves the filters alone when the user could not be refreshed", async () => {
    wrapper = await mountApp();
    mockPruneStaleProviderFilters.mockClear();
    mockRefreshCurrentUser.mockResolvedValueOnce(false);

    await signalEvent(EventType.PROVIDERS_UPDATED);

    // pruning saves the whole preference set, so it must not run against the old copy
    expect(mockPruneStaleProviderFilters).not.toHaveBeenCalled();
  });

  it("refreshes the user when the server says it changed", async () => {
    wrapper = await mountApp();
    mockPruneStaleProviderFilters.mockClear();

    await signalEvent(EventType.USER_UPDATED);

    expect(mockRefreshCurrentUser).toHaveBeenCalledOnce();
    expect(mockPruneStaleProviderFilters).not.toHaveBeenCalled();
  });

  it("waits for the startup data before revealing the main app", async () => {
    const serverState = createDeferred<void>();
    apiMock.fetchState.mockReturnValue(serverState.promise);
    wrapper = mountAppWithoutSettling();

    await flushPromises();
    expect(apiMock.fetchState).toHaveBeenCalledOnce();
    expectLibraryCountsNotCalled();
    expect(mockTrackLiveSources).not.toHaveBeenCalled();
    // The server state is still in flight: revealing the app here would
    // render it with an unknown set of enabled plugins.
    expect(apiMock.state.value).not.toBe("initialized");
    expect(mockInitializeWebPlayerModeSync).not.toHaveBeenCalled();
    expect(wrapper.find("router-view-stub").exists()).toBe(false);

    serverState.resolve();
    await flushPromises();
    expect(apiMock.state.value).toBe("initialized");
    expect(wrapper.find("router-view-stub").exists()).toBe(true);
    expectStartupDataRequestedBeforeReveal();
  });

  it("sets the browser title from the selected player's current media", async () => {
    storeMock.activePlayer = {
      current_media: { title: "Song Title", artist: "Artist Name" },
    };

    wrapper = await mountApp();

    expect(document.title).toBe("Song Title — Artist Name");
  });

  it("uses the branded browser title when current media is incomplete", async () => {
    storeMock.activePlayer = { current_media: { title: "Song Title" } };

    wrapper = await mountApp();

    expect(document.title).toBe("Music Assistant - Your music, Your way");
  });

  it("uses the branded browser title when browser media controls are disabled", async () => {
    localStorage.setItem(
      "frontend.settings.enable_browser_controls",
      "disabled",
    );
    storeMock.activePlayer = {
      current_media: { title: "Song Title", artist: "Artist Name" },
    };

    wrapper = await mountApp();

    expect(document.title).toBe("Music Assistant - Your music, Your way");
  });

  it("updates the browser title when browser media controls are toggled", async () => {
    storeMock.activePlayer = {
      current_media: { title: "Song Title", artist: "Artist Name" },
    };

    wrapper = await mountApp();
    saveDeviceSetting("enable_browser_controls", "disabled");
    await nextTick();
    expect(document.title).toBe("Music Assistant - Your music, Your way");

    saveDeviceSetting("enable_browser_controls", "web_player");
    await nextTick();
    expect(document.title).toBe("Song Title — Artist Name");
  });

  it.each(["party", "music_quiz"] as const)(
    "does not mount browser media controls for a %s guest fallback tab",
    async (type) => {
      guestType.value = type;
      // Hand the tab a media session, so being a guest is the only thing left
      // that can withhold the controls.
      stubMediaSession();
      apiMock.getCurrentUserInfo.mockResolvedValue(
        user({
          role: UserRole.GUEST,
          user_id: "guest-id",
          username: type === "party" ? "party_guest" : "music_quiz_guest",
        }),
      );
      webPlayerMock.audioSource = "controls_only";
      webPlayerMock.interacted = true;
      webPlayerMock.tabMode = "controls_only";

      wrapper = await mountApp();

      expect(
        wrapper.findComponent({ name: "PlayerBrowserMediaControls" }).exists(),
      ).toBe(false);
    },
  );

  it("keeps browser media controls for regular fallback tabs", async () => {
    stubMediaSession();
    webPlayerMock.audioSource = "controls_only";
    webPlayerMock.interacted = true;
    webPlayerMock.tabMode = "controls_only";

    wrapper = await mountApp();

    expect(
      wrapper.findComponent({ name: "PlayerBrowserMediaControls" }).exists(),
    ).toBe(true);
  });

  it("leaves media controls to Sendspin in the playback tab", async () => {
    stubMediaSession();
    webPlayerMock.audioSource = "controls_only";
    webPlayerMock.browserControlsMode = "active_player";
    webPlayerMock.interacted = true;
    webPlayerMock.player_id = "web-player";
    webPlayerMock.tabMode = "sendspin_with_controls";

    wrapper = await mountApp();

    expect(
      wrapper.findComponent({ name: "PlayerBrowserMediaControls" }).exists(),
    ).toBe(false);
    expect(wrapper.findComponent({ name: "SendspinPlayer" }).exists()).toBe(
      true,
    );
  });

  it("does not control the selected player in built-in-only mode", async () => {
    const mediaSession = stubMediaSession();
    webPlayerMock.audioSource = "controls_only";
    webPlayerMock.browserControlsMode = "web_player";
    webPlayerMock.interacted = true;
    webPlayerMock.tabMode = "controls_only";

    wrapper = await mountApp();

    expect(
      wrapper.findComponent({ name: "PlayerBrowserMediaControls" }).exists(),
    ).toBe(false);
    expect(mediaSession.metadata).toBeNull();
    expect(mediaSession.playbackState).toBe("none");
  });

  it("clears media controls when no component owns them", async () => {
    const mediaSession = stubMediaSession();
    webPlayerMock.audioSource = "disabled";
    webPlayerMock.browserControlsMode = "active_player";
    webPlayerMock.interacted = true;
    webPlayerMock.tabMode = "controls_only";

    wrapper = await mountApp();

    expect(mediaSession.metadata).toBeNull();
    expect(mediaSession.playbackState).toBe("none");
    expect(mediaSession.setActionHandler).toHaveBeenCalledTimes(7);
  });

  it("clears browser media controls on participant routes for regular users", async () => {
    const mediaSession = stubMediaSession();
    webPlayerMock.audioSource = "controls_only";
    webPlayerMock.interacted = true;
    webPlayerMock.tabMode = "controls_only";
    wrapper = await mountApp();

    if (routeState.current) {
      routeState.current.meta = { disableMediaSession: true };
    }
    await nextTick();

    expect(
      wrapper.findComponent({ name: "PlayerBrowserMediaControls" }).exists(),
    ).toBe(false);
    expect(mediaSession.metadata).toBeNull();
    expect(mediaSession.playbackState).toBe("none");
    expect(mediaSession.setPositionState).toHaveBeenCalledWith();
    expect(mediaSession.setActionHandler).toHaveBeenCalledTimes(7);

    if (routeState.current) routeState.current.meta = {};
    await nextTick();

    expect(
      wrapper.findComponent({ name: "PlayerBrowserMediaControls" }).exists(),
    ).toBe(true);
  });

  it("remembers a temporary remote connection after regular login", async () => {
    apiMock.state.value = "auth_required";
    wrapper = mountAppWithoutSettling();

    wrapper.findComponent({ name: "Login" }).vm.$emit("authenticated", {
      token: "regular-token",
      user: {
        preferences: {},
        role: "user",
        user_id: "user-id",
        username: "regular-user",
      },
    });

    await flushPromises();
    expect(mockRememberCurrentRemoteConnection).toHaveBeenCalledOnce();
    expect(authManagerMock.setToken).toHaveBeenCalledWith(
      "regular-token",
      "local:http://music-assistant.test",
    );
  });

  const signedInUser = user({
    role: UserRole.USER,
    user_id: "signed-in-id",
    username: "signed-in",
  });

  it.each([
    {
      signIn: "token",
      credentials: { token: "regular-token", user: signedInUser },
      tokensSet: 1,
    },
    {
      signIn: "password",
      credentials: { username: "signed-in", password: "secret" },
      tokensSet: 1,
    },
    { signIn: "ingress", credentials: { user: signedInUser }, tokensSet: 0 },
  ])(
    "starts with the user the $signIn sign-in verified",
    async ({ credentials, tokensSet }) => {
      apiMock.state.value = "auth_required";
      apiMock.loginWithCredentials.mockResolvedValue({
        token: "password-token",
        user: signedInUser,
      });
      wrapper = mountAppWithoutSettling();
      const atAuthenticated: unknown[] = [];
      const stop = watch(
        () => apiMock.state.value,
        (state) => {
          if (state !== "authenticated") return;
          atAuthenticated.push(
            authManagerMock.setToken.mock.calls.length,
            storeMock.currentUser,
          );
        },
        { flush: "sync" },
      );

      wrapper
        .findComponent({ name: "Login" })
        .vm.$emit("authenticated", credentials);
      await flushPromises();
      stop();

      // token and user are in place before anything reacts to the sign-in
      expect(atAuthenticated).toEqual([tokensSet, signedInUser]);
      expect(apiMock.getCurrentUserInfo).not.toHaveBeenCalled();
      expect(apiMock.state.value).toBe("initialized");
    },
  );

  describe("the offer to add a passkey", () => {
    const withPassword = { username: "signed-in", password: "secret" };

    async function signIn(credentials: object) {
      apiMock.state.value = "auth_required";
      apiMock.loginWithCredentials.mockResolvedValue({
        token: "password-token",
        user: signedInUser,
      });
      wrapper = mountAppWithoutSettling();
      wrapper
        .findComponent({ name: "Login" })
        .vm.$emit("authenticated", credentials);
      await flushPromises();
      expect(apiMock.state.value).toBe("initialized");
    }

    it("follows a sign-in with a password, once", async () => {
      await signIn(withPassword);
      expect(mockOfferPasskey).toHaveBeenCalledOnce();

      // the session is restored with its token after a dropped connection
      authManagerMock.getTokenFor.mockReturnValue("password-token");
      apiMock.authenticateWithToken.mockResolvedValue({ user: signedInUser });
      apiMock.state.value = "reconnecting";
      await flushPromises();
      apiMock.state.value = "connected";
      await flushPromises();

      expect(apiMock.state.value).toBe("initialized");
      expect(apiMock.authenticateWithToken).toHaveBeenCalledOnce();
      expect(mockOfferPasskey).toHaveBeenCalledOnce();
    });

    it("does not follow a sign-in with a token", async () => {
      await signIn({ token: "regular-token", user: signedInUser });

      expect(mockOfferPasskey).not.toHaveBeenCalled();
    });

    it("does not follow a session that is still signed in", async () => {
      wrapper = mountAppWithoutSettling();
      await flushPromises();

      expect(apiMock.state.value).toBe("initialized");
      expect(mockOfferPasskey).not.toHaveBeenCalled();
    });

    it("leaves the screen to the setup of a new server", async () => {
      apiMock.serverInfo.value.onboard_done = false;
      authManagerMock.hasScope.mockReturnValue(true);

      await signIn(withPassword);

      expect(mockOnboardingOpen).toHaveBeenCalled();
      expect(mockOfferPasskey).not.toHaveBeenCalled();
    });
  });

  describe("a link to sign in a device", () => {
    let originalUrl: string;

    beforeEach(() => {
      originalUrl = window.location.href;
      window.history.replaceState(
        {},
        "",
        "/?theme=dark&user_code=RB4CSU66#/albums",
      );
    });

    afterEach(() => {
      window.history.replaceState({}, "", originalUrl);
    });

    const address = () =>
      window.location.pathname + window.location.search + window.location.hash;

    function expectOpened() {
      expect(mockOpenDeviceSignIn).toHaveBeenCalledExactlyOnceWith("RB4CSU66");
      expect(address()).toBe("/?theme=dark#/albums");
    }

    function expectLeftAlone() {
      expect(mockOpenDeviceSignIn).not.toHaveBeenCalled();
      expect(address()).toBe("/?theme=dark&user_code=RB4CSU66#/albums");
    }

    it("opens the dialog for a user who is signed in, once", async () => {
      wrapper = await mountApp();
      expectOpened();

      authManagerMock.getTokenFor.mockReturnValue("token");
      apiMock.authenticateWithToken.mockResolvedValue({ user: signedInUser });
      apiMock.state.value = "reconnecting";
      await flushPromises();
      apiMock.state.value = "connected";
      await flushPromises();

      expect(apiMock.state.value).toBe("initialized");
      expect(apiMock.authenticateWithToken).toHaveBeenCalledOnce();
      expect(mockOpenDeviceSignIn).toHaveBeenCalledOnce();
    });

    it.each([
      ["a password", { username: "signed-in", password: "secret" }],
      ["a token", { token: "regular-token", user: signedInUser }],
    ])(
      "waits for a sign-in with %s and goes before the offers",
      async (_how, credentials) => {
        apiMock.state.value = "auth_required";
        apiMock.loginWithCredentials.mockResolvedValue({
          token: "password-token",
          user: signedInUser,
        });
        wrapper = mountAppWithoutSettling();
        await flushPromises();
        expectLeftAlone();

        wrapper
          .findComponent({ name: "Login" })
          .vm.$emit("authenticated", credentials);
        await flushPromises();

        expectOpened();
        expect(mockOfferPasskey).not.toHaveBeenCalled();
        expect(mockOfferSeasonalWrap).not.toHaveBeenCalled();
      },
    );

    it("goes before the welcome of a new member", async () => {
      apiMock.getCurrentUserInfo.mockResolvedValue(
        user({ role: UserRole.USER, created_at: new Date().toISOString() }),
      );
      authManagerMock.hasScope.mockImplementation(
        scopeChecker(BUILTIN_ROLE_SCOPES.user),
      );

      wrapper = await mountApp();

      expectOpened();
      expect(mockOnboardingOpen).not.toHaveBeenCalled();
    });

    it("waits while the setup wizard is on screen", async () => {
      onboardingActive.value = true;

      wrapper = await mountApp();

      expectLeftAlone();
    });

    it.each([
      ["party_guest", UserRole.GUEST],
      ["dashboard_viewer", UserRole.GUEST],
      ["a service account", UserRole.SERVICE],
    ])("opens nothing for %s", async (username, role) => {
      if (username === "party_guest") guestType.value = "party";
      authManagerMock.isDashboardViewer.mockReturnValue(
        username === "dashboard_viewer",
      );
      apiMock.getCurrentUserInfo.mockResolvedValue(user({ username, role }));

      wrapper = await mountApp();

      expectLeftAlone();
    });
  });

  describe("the servers known on this device", () => {
    const signedIn = user({ role: UserRole.USER, username: "regular-user" });
    const token = { token: "the-token", user: signedIn };

    async function signIn(credentials: object, isRemote: boolean) {
      apiMock.state.value = "auth_required";
      apiMock.isRemoteConnection.value = isRemote;
      apiMock.loginWithCredentials.mockResolvedValue(token);
      authManagerMock.getToken.mockReturnValue("the-token");
      wrapper = mountAppWithoutSettling();
      const login = wrapper.findComponent({ name: "Login" });
      Object.assign(login.vm, { handleAuthenticationError: vi.fn() });
      login.vm.$emit("authenticated", credentials);
      await flushPromises();
    }

    it.each([
      { how: "a token", credentials: token },
      {
        how: "a password",
        credentials: { username: "regular-user", password: "secret" },
      },
    ])("include one signed in to with $how", async ({ credentials }) => {
      authManagerMock.isGuestSessionToken.mockReturnValue(false);

      await signIn(credentials, true);

      expect(mockRememberKnownServer).toHaveBeenCalledExactlyOnceWith(
        "the-remote-id",
      );
    });

    it("leave out one that refuses the password", async () => {
      authManagerMock.isGuestSessionToken.mockReturnValue(false);
      vi.spyOn(console, "error").mockImplementationOnce(() => {});
      apiMock.loginWithCredentials.mockRejectedValueOnce(new Error("Wrong"));

      await signIn({ username: "regular-user", password: "wrong" }, true);

      expect(mockRememberKnownServer).not.toHaveBeenCalled();
    });

    it("leave out one joined as a guest", async () => {
      authManagerMock.isGuestSessionToken.mockReturnValue(true);

      await signIn(token, true);

      expect(mockRememberKnownServer).not.toHaveBeenCalled();
      expect(authManagerMock.isGuestSessionToken).toHaveBeenCalledWith(
        "the-token",
      );
    });

    it("leave out one on a direct connection", async () => {
      authManagerMock.isGuestSessionToken.mockReturnValue(false);

      await signIn(token, false);

      expect(mockRememberKnownServer).not.toHaveBeenCalled();
    });
  });

  it("clears proxy mode before connecting to a local server", async () => {
    apiMock.state.value = "disconnected";
    wrapper = mountAppWithoutSettling();

    wrapper
      .findComponent({ name: "Login" })
      .vm.$emit("local-connect", "http://music-assistant.local:8095");

    await flushPromises();
    expect(apiMock.initialize).toHaveBeenCalledWith(
      "http://music-assistant.local:8095",
    );
    expect(mockProxyEnsureReady).toHaveBeenCalledOnce();
    expect(mockProxySetTransport).toHaveBeenCalledWith(null);
    expect(mockProxySetTransport.mock.invocationCallOrder[0]).toBeLessThan(
      apiMock.initialize.mock.invocationCallOrder[0],
    );
  });

  it.each(["local-connect", "connected"])(
    "hands the reason a connection failed to the login screen (%s)",
    async (event) => {
      const reason = new DOMException("insecure", "SecurityError");
      vi.spyOn(console, "error").mockImplementation(() => {});
      apiMock.state.value = "disconnected";
      apiMock.initialize.mockRejectedValueOnce(reason);
      wrapper = mountAppWithoutSettling();

      const handleConnectionError = vi.fn();
      const login = wrapper.findComponent({ name: "Login" });
      Object.assign(login.vm, { handleConnectionError });
      login.vm.$emit(event, "http://music-assistant.local:8095");

      await flushPromises();
      expect(handleConnectionError).toHaveBeenCalledExactlyOnceWith(reason);
    },
  );

  it("withholds the main app on a remote connection until the proxy is ready", async () => {
    apiMock.isRemoteConnection.value = true;
    proxyState.isReady.value = false;

    wrapper = await mountApp();

    expect(wrapper.find("router-view-stub").exists()).toBe(false);
    // The login screen is gone too: this is the proxy gate, not a sign-in prompt.
    expect(wrapper.findComponent({ name: "Login" }).exists()).toBe(false);
  });

  it("shows the main app on a remote connection once the proxy is ready", async () => {
    apiMock.isRemoteConnection.value = true;
    proxyState.isReady.value = true;

    wrapper = await mountApp();

    expect(wrapper.find("router-view-stub").exists()).toBe(true);
  });

  it("reveals the main app when the proxy turns ready after mount", async () => {
    apiMock.isRemoteConnection.value = true;
    proxyState.isReady.value = false;
    wrapper = await mountApp();

    // The service worker reports ready asynchronously, so the gate has to lift
    // on a connection that mounted before it was controlling the page.
    proxyState.isReady.value = true;
    await nextTick();

    expect(wrapper.find("router-view-stub").exists()).toBe(true);
  });

  it("keeps the app on screen while a reconnect is in progress", async () => {
    wrapper = await mountApp();
    vi.useFakeTimers();

    apiMock.state.value = "reconnecting";
    await nextTick();
    expect(wrapper.find("router-view-stub").exists()).toBe(true);
    expect(wrapper.findComponent({ name: "Login" }).exists()).toBe(false);
    expect(toast.loading).toHaveBeenCalledOnce();

    // A reconnect that takes too long hands over to the login screen after all.
    vi.advanceTimersByTime(10_000);
    await nextTick();
    expect(wrapper.find("router-view-stub").exists()).toBe(false);
    expect(wrapper.findComponent({ name: "Login" }).exists()).toBe(true);
    expect(toast.dismiss).toHaveBeenCalled();
  });

  it.each(["party", "music_quiz"] as const)(
    "records an ended %s guest session when reconnecting is rejected",
    async (type) => {
      guestType.value = type;
      wrapper = await mountApp();
      // Second call runs after the guest session is cleared: nothing is left.
      authManagerMock.getToken
        .mockReturnValueOnce("guest-token")
        .mockReturnValue(null);
      apiMock.authenticateWithToken.mockRejectedValue(new Error("revoked"));

      await reconnect();

      expect(sessionStorage.getItem("ma_guest_session_ended")).toBe(type);
      expect(authManagerMock.clearGuestSession).toHaveBeenCalledOnce();
      expect(authManagerMock.returnToFullApp).not.toHaveBeenCalled();
      expect(apiMock.requireAuthentication).toHaveBeenCalledOnce();
    },
  );

  it("hands a reconnecting guest back to its own session when it has one", async () => {
    guestType.value = "party";
    wrapper = await mountApp();
    authManagerMock.getToken
      .mockReturnValueOnce("guest-token")
      .mockReturnValue("admin-token");
    apiMock.authenticateWithToken.mockRejectedValue(new Error("revoked"));

    await reconnect();

    expect(authManagerMock.returnToFullApp).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem("ma_guest_session_ended")).toBeNull();
    expect(apiMock.requireAuthentication).not.toHaveBeenCalled();
  });

  it("keeps a rejected regular reconnect on the sign-in path", async () => {
    wrapper = await mountApp();
    authManagerMock.getToken.mockReturnValue("admin-token");
    apiMock.authenticateWithToken.mockRejectedValue(new Error("expired"));

    await reconnect();

    expect(sessionStorage.getItem("ma_guest_session_ended")).toBeNull();
    expect(authManagerMock.clearGuestSession).not.toHaveBeenCalled();
    expect(apiMock.requireAuthentication).toHaveBeenCalledOnce();
  });

  it("asks to sign in on a reconnect when the token is for another server", async () => {
    wrapper = await mountApp();
    authManagerMock.getToken.mockReturnValue("admin-token");
    authManagerMock.getTokenFor.mockReturnValue(null);

    await startReconnect();
    await flushPromises();

    expect(authManagerMock.getTokenFor).toHaveBeenCalledExactlyOnceWith(
      "local:http://music-assistant.test",
    );
    expect(apiMock.authenticateWithToken).not.toHaveBeenCalled();
    expect(apiMock.requireAuthentication).toHaveBeenCalledOnce();
  });

  describe("reloading for changed permissions", () => {
    const ROLE_SCOPES = {
      admin: [...BUILTIN_ROLE_SCOPES.admin],
      user: [...BUILTIN_ROLE_SCOPES.user],
    };
    // the roles as the server lists them, by the scopes each one grants
    const listedRoles = (roleScopes: Record<string, string[]>) =>
      Object.entries(roleScopes).map(([role_id, scopes]) =>
        role({ role_id, scopes }),
      );
    let reload: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      reload = vi.spyOn(window.location, "reload").mockImplementation(() => {});
      apiMock.getRoles.mockResolvedValue(listedRoles(ROLE_SCOPES));
    });

    afterEach(() => {
      reload.mockRestore();
    });

    it.each([
      {
        change: "the user got another role",
        role: UserRole.ADMIN,
        roleScopes: ROLE_SCOPES,
      },
      {
        change: "the role lost scopes",
        role: UserRole.USER,
        roleScopes: { ...ROLE_SCOPES, user: [...BUILTIN_ROLE_SCOPES.guest] },
      },
      {
        change: "the user got another role with the same scopes",
        role: "household_member",
        roleScopes: {
          ...ROLE_SCOPES,
          household_member: [...BUILTIN_ROLE_SCOPES.user],
        },
      },
    ])(
      "reloads the app when a reconnect finds $change",
      async ({ role, roleScopes }) => {
        wrapper = await mountApp();
        apiMock.fetchState.mockClear();
        const changedUser = user({
          role,
          user_id: "user-id",
          username: "regular-user",
        });
        apiMock.authenticateWithToken.mockResolvedValue({ user: changedUser });
        apiMock.getRoles.mockResolvedValue(listedRoles(roleScopes));

        await reconnectAndInitialize();

        expect(reload).toHaveBeenCalledOnce();
        // the reloaded app does the rest of the initialization
        expect(apiMock.fetchState).not.toHaveBeenCalled();
      },
    );

    it("keeps the app running when a reconnect finds the same scopes", async () => {
      wrapper = await mountApp();
      apiMock.fetchState.mockClear();
      apiMock.getCurrentUserInfo.mockClear();
      // the same scopes, listed in another order
      apiMock.getRoles.mockResolvedValue(
        listedRoles({
          ...ROLE_SCOPES,
          user: [...BUILTIN_ROLE_SCOPES.user].reverse(),
        }),
      );

      await reconnectAndInitialize();

      expect(reload).not.toHaveBeenCalled();
      // the reconnect starts with the user the token sign-in verified
      expect(apiMock.getCurrentUserInfo).not.toHaveBeenCalled();
      expect(apiMock.fetchState).toHaveBeenCalledOnce();
      expect(apiMock.state.value).toBe("initialized");
    });

    it("never reloads on the first initialization", async () => {
      // what the store holds before is no earlier initialization of this app
      storeMock.currentUser = user({ role: UserRole.ADMIN });
      storeMock.roleScopes = ROLE_SCOPES;

      wrapper = await mountApp();

      expect(reload).not.toHaveBeenCalled();
      expect(storeMock.currentUser?.role).toBe(UserRole.USER);
    });
  });

  it("takes the safe area padding over in an ingress session", async () => {
    storeMock.isIngressSession = true;

    wrapper = await mountApp();

    expect(mockSubscribeToHAProperties).toHaveBeenCalledWith({
      handleSafeArea: true,
      kioskMode: true,
    });
  });

  it("leaves the Home Assistant chrome up when kiosk mode is turned off", async () => {
    storeMock.isIngressSession = true;
    mockGetKioskModePreference.mockReturnValue(false);

    wrapper = await mountApp();

    expect(mockSubscribeToHAProperties).toHaveBeenCalledWith({
      handleSafeArea: true,
      kioskMode: false,
    });
  });

  it("keeps a way back to Home Assistant while the server is away", async () => {
    haStateMock.kioskModeEnabled = true;
    wrapper = await mountApp();
    expect(wrapper.find(".ha-escape-button").exists()).toBe(false);

    // The app, sidebar and all, stays up while a reconnect is in progress.
    vi.useFakeTimers();
    apiMock.state.value = "reconnecting";
    await nextTick();
    expect(wrapper.find(".ha-escape-button").exists()).toBe(false);

    // The login screen replaces the whole app, sidebar and all, and kiosk mode
    // has left Home Assistant nothing on screen either: without this the panel
    // is a spinner with nowhere to go for as long as the server stays away.
    vi.advanceTimersByTime(10_000);
    await nextTick();
    expect(wrapper.find(".ha-escape-button").exists()).toBe(true);
  });

  it("leaves the escape button off while Home Assistant shows its own menu", async () => {
    haStateMock.kioskModeEnabled = false;
    wrapper = await mountApp();

    apiMock.state.value = "reconnecting";
    await nextTick();

    expect(wrapper.find(".ha-escape-button").exists()).toBe(false);
  });

  it("leaves the safe area to the host outside an ingress session", async () => {
    wrapper = await mountApp();

    expect(mockSubscribeToHAProperties).not.toHaveBeenCalled();
  });

  it("keeps the safe area subscription it already has across a reconnect", async () => {
    storeMock.isIngressSession = true;
    haStateMock.isSubscribed = true;

    wrapper = await mountApp();

    expect(mockSubscribeToHAProperties).not.toHaveBeenCalled();
  });

  it("re-authenticates an ingress session through the proxy on reconnect", async () => {
    storeMock.isIngressSession = true;
    wrapper = await mountApp();
    const ingressUser = user({
      role: UserRole.ADMIN,
      user_id: "ingress-user",
      username: "ingress-user",
    });
    apiMock.getCurrentUserInfo.mockClear();
    apiMock.getCurrentUserInfo.mockResolvedValue(ingressUser);

    await startReconnect();

    await flushPromises();
    expect(storeMock.currentUser).toBe(ingressUser);
    expect(apiMock.getCurrentUserInfo).toHaveBeenCalledOnce();
    expect(apiMock.authenticateWithToken).not.toHaveBeenCalled();
    expect(apiMock.requireAuthentication).not.toHaveBeenCalled();
  });

  it("asks for authentication when an ingress reconnect finds no user", async () => {
    storeMock.isIngressSession = true;
    wrapper = await mountApp();
    apiMock.getCurrentUserInfo.mockClear();
    apiMock.getCurrentUserInfo.mockResolvedValue(null);

    await startReconnect();

    await flushPromises();
    expect(apiMock.requireAuthentication).toHaveBeenCalledOnce();
    expect(apiMock.getCurrentUserInfo).toHaveBeenCalledOnce();
  });

  it("asks for authentication when an ingress reconnect fails", async () => {
    storeMock.isIngressSession = true;
    wrapper = await mountApp();
    apiMock.getCurrentUserInfo.mockClear();
    apiMock.getCurrentUserInfo.mockRejectedValue(new Error("proxy down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await startReconnect();

    await flushPromises();
    expect(apiMock.requireAuthentication).toHaveBeenCalledOnce();
    expect(apiMock.getCurrentUserInfo).toHaveBeenCalledOnce();
  });

  it("starts the app in the language of the account", async () => {
    const download = createDeferred();
    mockSwitchLocale.mockImplementation(async (locale) => {
      await download.promise;
      i18nMock.global.locale.value = locale;
    });
    apiMock.getCurrentUserInfo.mockResolvedValue(
      user({ preferences: { language: "nl" } }),
    );

    wrapper = mountAppWithoutSettling();
    await flushPromises();
    expect(mockSwitchLocale).toHaveBeenCalledWith("nl");
    expect(apiMock.fetchState).not.toHaveBeenCalled();
    expect(apiMock.state.value).toBe("authenticated");

    download.resolve();
    await flushPromises();
    expect(apiMock.state.value).toBe("initialized");
    // the server localizes the state for the locale it was told before
    expect(apiMock.setLocale).toHaveBeenCalledWith("nl");
    expect(apiMock.setLocale).toHaveBeenCalledBefore(apiMock.fetchState);
  });

  it("leaves the language alone on an account without one", async () => {
    apiMock.getCurrentUserInfo.mockResolvedValue(
      user({ preferences: { language: "auto" } }),
    );

    wrapper = await mountApp();

    expect(mockSwitchLocale).not.toHaveBeenCalled();
  });

  it("pushes a locale change to the server", async () => {
    wrapper = await mountAuthenticatedApp();

    i18nMock.global.locale.value = "de";

    await flushPromises();
    expect(apiMock.setLocale).toHaveBeenCalledWith("de");
    expect(apiMock.fetchState).toHaveBeenCalledOnce();
  });

  it("skips the state refresh for a guest after a locale change", async () => {
    guestType.value = "party";
    wrapper = await mountAuthenticatedApp();

    i18nMock.global.locale.value = "de";

    await flushPromises();
    expect(apiMock.setLocale).toHaveBeenCalledWith("de");
    expect(apiMock.fetchState).not.toHaveBeenCalled();
  });

  it("survives a failed locale push", async () => {
    apiMock.setLocale.mockRejectedValue(new Error("offline"));
    wrapper = await mountAuthenticatedApp();

    i18nMock.global.locale.value = "de";

    await flushPromises();
    expect(apiMock.setLocale).toHaveBeenCalledWith("de");
    expect(apiMock.fetchState).not.toHaveBeenCalled();
  });
});

/**
 * Drive the connection through a reconnect, which re-authenticates the token.
 */
async function reconnect() {
  await startReconnect();
  await flushPromises();
  expect(apiMock.authenticateWithToken).toHaveBeenCalled();
}

/**
 * Drive the connection through a reconnect that accepts the token, after which
 * the app initializes again.
 */
async function reconnectAndInitialize() {
  authManagerMock.getToken.mockReturnValue("regular-token");
  await reconnect();
}

/**
 * Take the connection down and back up, without waiting for a particular
 * re-authentication route.
 */
async function startReconnect() {
  apiMock.state.value = "reconnecting";
  await nextTick();
  apiMock.state.value = "connected";
  await nextTick();
}

/**
 * Mount the app and leave it in the authenticated state, with the calls made
 * during initialization cleared so later assertions only see fresh ones.
 */
async function mountAuthenticatedApp() {
  const mounted = await mountApp();
  apiMock.state.value = "authenticated";
  await nextTick();
  apiMock.fetchState.mockClear();
  return mounted;
}

/**
 * Mount the app, register it for teardown, and wait for initialization to
 * settle.
 *
 * Initialization runs entirely on the microtask queue, so one flush covers it;
 * a timer anywhere in that path would need vi.waitFor instead.
 */
async function mountApp() {
  const mounted = mountAppWithoutSettling();
  await flushPromises();
  expect(apiMock.state.value).toBe("initialized");
  expect(mockInitializeWebPlayerModeSync).toHaveBeenCalledOnce();
  expect(apiMock.subscribe).toHaveBeenCalledTimes(3);
  return mounted;
}

/**
 * Mount the app and register it for teardown, without waiting for
 * initialization to settle; the test drives what happens next.
 */
function mountAppWithoutSettling() {
  // Registered at mount time so afterEach unmounts the app even when a
  // caller's assertion throws: a live instance keeps reacting to api.state
  // and corrupts every later test.
  wrapper = shallowMount(App, {
    global: {
      stubs: {
        RouterView: true,
      },
    },
  });
  return wrapper;
}

async function signalEvent(eventType: EventType) {
  const callbacks = apiMock.subscribe.mock.calls
    .filter(([event]) => event === eventType)
    .map(([, callback]) => callback as () => void | Promise<void>);
  expect(callbacks).toHaveLength(1);
  await Promise.all(callbacks.map((callback) => callback()));
}

function expectLibraryCountsNotCalled() {
  expect(apiMock.getLibraryAlbumsCount).not.toHaveBeenCalled();
  expect(apiMock.getLibraryArtistsCount).not.toHaveBeenCalled();
  expect(apiMock.getLibraryAudiobooksCount).not.toHaveBeenCalled();
  expect(apiMock.getLibraryPlaylistsCount).not.toHaveBeenCalled();
  expect(apiMock.getLibraryPodcastsCount).not.toHaveBeenCalled();
  expect(apiMock.getLibraryRadiosCount).not.toHaveBeenCalled();
  expect(apiMock.getLibraryTracksCount).not.toHaveBeenCalled();
}

function expectStartupDataRequestedBeforeReveal() {
  expect(mockInitializeWebPlayerModeSync).toHaveBeenCalledOnce();
  expect(apiMock.fetchState).toHaveBeenCalledBefore(
    mockInitializeWebPlayerModeSync,
  );
}

/**
 * Create a promise the test resolves itself, to hold a startup step open.
 */
function createDeferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

/**
 * Give the tab a media session, as a browser that supports one would.
 */
function stubMediaSession() {
  const session = {
    metadata: {} as MediaMetadata | null,
    playbackState: "playing" as MediaSessionPlaybackState,
    setActionHandler: vi.fn(),
    setPositionState: vi.fn(),
  };
  Object.defineProperty(navigator, "mediaSession", {
    configurable: true,
    value: session,
  });
  return session;
}

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key) {
      return values.get(key) ?? null;
    },
    key(index) {
      return Array.from(values.keys())[index] ?? null;
    },
    removeItem(key) {
      values.delete(key);
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}
