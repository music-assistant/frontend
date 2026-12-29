import type { useExternalSignIn } from "@/composables/useExternalSignIn";
import { createRemoteConnectionIdentity } from "@/helpers/connection_identity";
import { getDashboardConnectionTarget } from "@/helpers/dashboard_connection";
import {
  takeExternalLoginReturn,
  takeRemoteSignIn,
} from "@/helpers/external_login";
import {
  clearGuestSessionEnded,
  clearPendingGuestAuth,
  GUEST_REMOTE_ID_STORAGE_KEY,
  PENDING_JOIN_CODE_STORAGE_KEY,
  PENDING_JOIN_TYPE_STORAGE_KEY,
  setPendingGuestAuth,
} from "@/helpers/guest_session";
import { hasHomeAssistantIngressPath } from "@/helpers/ingress";
import { hasSignInReturned, preventAutoLaunch } from "@/helpers/login_page";
import {
  getRememberedDashboardConnection,
  getStoredRemoteId,
  getStoredServerAddress,
  hasGuestConnectionContext,
  rememberDashboardConnection,
  rememberRemoteId,
  rememberServerAddress,
  STORAGE_KEY_REMOTE_ID,
} from "@/helpers/remembered_connection";
import {
  buildWebSocketUrl,
  getWebSocketUrlFromLocation,
} from "@/helpers/server_address";
import {
  connectRemote,
  getCurrentConnectionIdentity,
  tryConnect,
  waitForApiConnection,
} from "@/helpers/server_connection";
import { api, ConnectionLostError } from "@/plugins/api";
import type { User } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { useI18n } from "vue-i18n";
import type { ConnectState, LoginEmit } from "./useConnectState";
import type { DashboardConnect } from "./useDashboardConnect";
import type { GuestJoin } from "./useGuestJoin";
import type { HostingContext } from "./useHostingContext";

export interface AutoConnectOptions {
  state: ConnectState;
  emit: LoginEmit;
  hosting: HostingContext;
  guestJoin: GuestJoin;
  dashboard: DashboardConnect;
  externalSignIn: Pick<
    ReturnType<typeof useExternalSignIn>,
    "setLinkAside" | "completeExternalLogin"
  >;
  // loads how the server signs users in and shows that
  showSignIn: () => Promise<void>;
  // the user Home Assistant signs in, if any
  getIngressUser: () => Promise<User | undefined>;
  // connects to a server address and shows its sign-in form
  performLocalConnect: (address: string) => Promise<void>;
}

type StoredTokenAuthResult =
  "authenticated" | "failed" | "guest-session-ended" | "reloading";

/**
 * Connecting without asking, from what the URL and this browser hold.
 *
 * :param options: The state and events of the login page, and its other ways to
 *     connect.
 */
export function useAutoConnect(options: AutoConnectOptions) {
  const { emit, showSignIn, getIngressUser, performLocalConnect } = options;
  const {
    step,
    serverAddress,
    connectionError,
    connectionErrorTitle,
    connectionStatusMessage,
    isRemoteConnection,
    connectedServerName,
    setRemoteIdFromString,
  } = options.state;
  const {
    isRemoteOnlyMode,
    isIngressMode,
    isHostedWithAPI,
    checkIfHostedWithAPI,
  } = options.hosting;
  const {
    tryPendingGuestAuth,
    cleanGuestJoinUrl,
    showGuestSessionEnded,
    restoreGuestSessionEnded,
  } = options.guestJoin;
  const { connectDashboard, completeDashboardAuth } = options.dashboard;
  const { setLinkAside, completeExternalLogin } = options.externalSignIn;
  const { t } = useI18n();

  /**
   * Smart auto-connect logic
   */
  const autoConnect = async () => {
    step.value = "auto-connect";
    connectionStatusMessage.value = t(
      "login.checking_stored",
      "Checking for saved connection...",
    );

    // Opening a method again would hide why a returned sign-in failed.
    if (hasSignInReturned()) preventAutoLaunch();

    // A sign-in returning from its identity provider goes first, and its code
    // (taken from the URL here) is never mistaken for a token below.
    const externalLogin = takeExternalLoginReturn();
    if (externalLogin && !setLinkAside(externalLogin)) {
      await completeExternalLogin(externalLogin);
      return;
    }

    // Check for auth code from setup flow in URL
    const urlParams = new URLSearchParams(window.location.search);
    const authCode = urlParams.get("code");
    const urlRemoteId = urlParams.get("remote_id");
    // Guest code is the short code (e.g., "ABCD1234") exchanged for JWT
    const urlJoinCode = urlParams.get("join");
    // Dashboard code: same short-code exchange as a guest join, but for a Chromecast dashboard session; carries its own destination route.
    const urlDashboardCode = urlParams.get("dashboard");

    // A guest session the server ended has nothing left to auto-connect with, so
    // keep explaining that instead of falling through to the sign-in form. A fresh
    // code in the URL supersedes it: that is the recovery we asked the guest for.
    if (urlJoinCode || urlDashboardCode) {
      clearGuestSessionEnded();
    } else if (restoreGuestSessionEnded()) {
      return;
    }

    // Also check for pending guest code from sessionStorage (survives SW reload)
    const pendingJoinCode = sessionStorage.getItem(
      PENDING_JOIN_CODE_STORAGE_KEY,
    );
    const pendingJoinType = sessionStorage.getItem(
      PENDING_JOIN_TYPE_STORAGE_KEY,
    );
    const storedRemoteIdForPending =
      sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY) ||
      localStorage.getItem(STORAGE_KEY_REMOTE_ID);

    // Determine the effective guest code and remote ID
    // Priority: URL params > sessionStorage (for reload recovery)
    let effectiveJoinCode = urlJoinCode || null;
    let effectiveRemoteId = urlRemoteId;

    // If no guest code in URL but we have a pending one in sessionStorage, use that
    // This handles the case where SW reload cleared the URL but code was stored
    if (
      !effectiveJoinCode &&
      pendingJoinCode &&
      pendingJoinType !== "local" &&
      storedRemoteIdForPending
    ) {
      effectiveJoinCode = pendingJoinCode;
      effectiveRemoteId = storedRemoteIdForPending;
    }

    if (effectiveRemoteId && effectiveJoinCode) {
      const cleanRemoteId = effectiveRemoteId
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");

      if (cleanRemoteId.length === 26) {
        setPendingGuestAuth(effectiveJoinCode, "remote");
        rememberRemoteId(cleanRemoteId);
        cleanGuestJoinUrl();

        connectionStatusMessage.value = t(
          "login.connecting_remote_party",
          "Connecting to party...",
        );

        try {
          setRemoteIdFromString(cleanRemoteId);
          step.value = "connecting";

          const transport = await connectRemote(cleanRemoteId);
          if (!transport) return;

          // Connection established, emit connected event
          emit("connected", transport);

          // Wait for API to be ready
          const apiConnected = await waitForApiConnection(15000);

          if (apiConnected) {
            const pendingGuestAuthResult = await tryPendingGuestAuth();
            if (pendingGuestAuthResult === "authenticated") {
              return; // Success - App.vue will complete initialization
            }
            if (pendingGuestAuthResult === "failed") return;
          }

          // Keep the pending code so the user can retry the connection.
          connectionError.value = t(
            "login.connection_failed",
            "Connection failed",
          );
          step.value = "error";
          return;
        } catch (error) {
          console.error("[Login] Remote party connection failed:", error);
          connectionError.value =
            error instanceof Error
              ? error.message
              : t("login.error_unknown", "Unknown error occurred");
          step.value = "error";
          return;
        }
      }
    }

    // Dashboard viewer on the hosted app (e.g. a Chromecast iframe); unlike guest codes, a mid-connection SW reload isn't recovered - re-cast for a fresh code.
    const viewerTarget = urlDashboardCode
      ? getDashboardConnectionTarget(urlParams, isRemoteOnlyMode.value)
      : null;
    if (urlDashboardCode && viewerTarget) {
      if (!(await connectDashboard(viewerTarget))) return;

      if (
        await completeDashboardAuth(urlDashboardCode, urlParams.get("path"))
      ) {
        rememberDashboardConnection(viewerTarget);
        return; // Success - App.vue will complete initialization
      }

      connectionError.value = t("login.connection_failed", "Connection failed");
      step.value = "error";
      return;
    }

    // If remote_id is in URL, pre-fill and auto-connect (when in remote-only mode).
    // This also serves as a fallback when both remote_id and join are present but
    // the combined handler above didn't succeed (e.g., connection error).
    let urlRemoteIdForAutoConnect: string | null = null;
    if (urlRemoteId) {
      console.debug("[Login] Found remote_id in URL:", urlRemoteId);
      const cleanRemoteId = urlRemoteId.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (cleanRemoteId.length === 26) {
        setRemoteIdFromString(cleanRemoteId);
        urlRemoteIdForAutoConnect = cleanRemoteId;
        // Store the join code in sessionStorage so the remote-only auto-connect
        // path can pick it up after establishing the WebRTC connection.
        if (urlJoinCode) {
          setPendingGuestAuth(urlJoinCode, "remote");
          rememberRemoteId(cleanRemoteId);
          cleanGuestJoinUrl(urlParams);
        } else {
          urlParams.delete("remote_id");
          const queryString = urlParams.toString();
          const newUrl =
            window.location.origin +
            window.location.pathname +
            (queryString ? `?${queryString}` : "") +
            window.location.hash;
          window.history.replaceState({}, "", newUrl);
        }
      }
    }

    // The server this tab started a sign-in on that returned with an auth code
    let signInRemoteId: string | null = null;

    // Handle auth code from OAuth flow (long codes, not 8-character guest codes)
    if (authCode && authCode.length > 8) {
      // Store the token and clean up the URL
      signInRemoteId = takeRemoteSignIn();
      // remote-only mode takes a code only from a sign-in this tab started
      if (signInRemoteId || !isRemoteOnlyMode.value) {
        authManager.setToken(
          authCode,
          createRemoteConnectionIdentity(signInRemoteId),
        );
      }
      urlParams.delete("code");
      const queryString = urlParams.toString();
      const newUrl =
        window.location.origin +
        window.location.pathname +
        (queryString ? "?" + queryString : "") +
        window.location.hash;
      window.history.replaceState({}, "", newUrl);
    }

    // Handle local guest code (no remote_id, just the join code)
    if (urlJoinCode && !urlRemoteId) {
      setPendingGuestAuth(urlJoinCode, "local");

      cleanGuestJoinUrl(urlParams);

      // Check if we're hosted with the API
      isHostedWithAPI.value = await checkIfHostedWithAPI();

      if (isHostedWithAPI.value) {
        connectionStatusMessage.value = t(
          "login.connecting_local_party",
          "Connecting to party...",
        );

        try {
          const address =
            window.location.origin +
            window.location.pathname.replace(/\/$/, "");
          serverAddress.value = address;

          emit("local-connect", address);
          rememberServerAddress(address);

          if (await waitForApiConnection()) {
            const pendingGuestAuthResult = await tryPendingGuestAuth();
            if (pendingGuestAuthResult === "authenticated") {
              return; // Success - App.vue will take over
            }
            if (pendingGuestAuthResult === "failed") {
              return;
            }
          }

          connectionError.value = t(
            "login.connection_failed",
            "Connection failed",
          );
          step.value = "error";
          return;
        } catch (error) {
          console.error("[Login] Local party connection failed:", error);
          connectionError.value =
            error instanceof Error
              ? error.message
              : t("login.error_unknown", "Unknown error occurred");
          step.value = "error";
          return;
        }
      }
    }

    if (urlDashboardCode && !urlRemoteId) {
      isHostedWithAPI.value = await checkIfHostedWithAPI();

      if (isHostedWithAPI.value) {
        connectionStatusMessage.value = t(
          "login.connecting_local_party",
          "Connecting to party...",
        );

        try {
          const address =
            window.location.origin +
            window.location.pathname.replace(/\/$/, "");
          serverAddress.value = address;

          emit("local-connect", address);

          if (await waitForApiConnection()) {
            if (
              await completeDashboardAuth(
                urlDashboardCode,
                urlParams.get("path"),
              )
            ) {
              return; // Success - App.vue will take over
            }
          }

          connectionError.value = t(
            "login.connection_failed",
            "Connection failed",
          );
          step.value = "error";
          return;
        } catch (error) {
          console.error("[Login] Local dashboard connection failed:", error);
          connectionError.value =
            error instanceof Error
              ? error.message
              : t("login.error_unknown", "Unknown error occurred");
          step.value = "error";
          return;
        }
      }
    }

    // Check if we're hosted with the API
    isHostedWithAPI.value = await checkIfHostedWithAPI();

    let currentHostConnected = false;
    if (hasHomeAssistantIngressPath()) {
      connectionStatusMessage.value = t(
        "login.connecting_ingress",
        "Connecting via Home Assistant...",
      );

      const address =
        window.location.origin + window.location.pathname.replace(/\/$/, "");
      serverAddress.value = address;

      emit("local-connect", address);
      currentHostConnected = await waitForApiConnection();
    }

    // If in remote-only mode, skip all local connection attempts
    if (isRemoteOnlyMode.value) {
      const storedRemoteId = getStoredRemoteId();

      // Check for pending guest code - if present, don't use stored token
      const hasPendingGuestCode = sessionStorage.getItem(
        PENDING_JOIN_CODE_STORAGE_KEY,
      );

      if (hasPendingGuestCode && storedRemoteId) {
        // Try to complete the guest auth flow after SW reload
        connectionStatusMessage.value = t(
          "login.connecting_remote_party",
          "Connecting to party...",
        );

        try {
          setRemoteIdFromString(storedRemoteId);
          step.value = "connecting";

          const transport = await connectRemote(storedRemoteId);
          if (!transport) return;
          emit("connected", transport);

          if (await waitForApiConnection(15000)) {
            const pendingGuestAuthResult = await tryPendingGuestAuth();
            if (pendingGuestAuthResult === "authenticated") {
              return;
            }
            if (pendingGuestAuthResult === "failed") {
              return;
            }
          }

          clearPendingGuestAuth();
          connectionErrorTitle.value = t(
            "login.error_party_auth_failed",
            "Couldn't join the party",
          );
          connectionError.value = null;
          step.value = "error";
          return;
        } catch (error) {
          console.error("[Login] Pending guest code recovery error:", error);
          // Fall through to show login form
        }
      } else if (hasPendingGuestCode) {
        clearPendingGuestAuth();
      }

      // A dashboard viewer reloading within its session
      const rememberedTarget = getRememberedDashboardConnection();
      if (rememberedTarget && !hasPendingGuestCode) {
        if (await connectDashboard(rememberedTarget))
          await tryStoredTokenAuth();
        return;
      }

      // Use stored token for auto-login (only if no pending guest code)
      const storedToken = hasPendingGuestCode ? null : authManager.getToken();

      // Auto-connect if we have remote_id from URL (from portal redirect)
      // or if we have stored credentials
      const remoteIdToConnect =
        urlRemoteIdForAutoConnect ||
        signInRemoteId ||
        (storedRemoteId && storedToken ? storedRemoteId : null);

      if (remoteIdToConnect) {
        console.debug(
          "[Login] Auto-connecting to remote:",
          remoteIdToConnect,
          urlRemoteIdForAutoConnect ? "(from URL)" : "(from storage)",
        );
        connectionStatusMessage.value = t(
          "login.connecting_remote",
          "Connecting to remote server...",
        );
        setRemoteIdFromString(remoteIdToConnect);

        try {
          const cleanRemoteId = remoteIdToConnect.trim().toUpperCase();
          const transport = await connectRemote(cleanRemoteId);
          if (!transport) return;

          emit("connected", transport);

          if (await waitForApiConnection()) {
            // Try to authenticate with stored token (if available)
            if (storedToken) {
              const storedTokenAuth = await tryStoredTokenAuth();
              if (storedTokenAuth === "authenticated") {
                console.info("[Login] Remote auto-login successful!");
              }
              if (storedTokenAuth !== "failed") return;
            }
          }

          // No token or token auth failed, show login form
          console.debug("[Login] Showing login form for remote connection");
          connectedServerName.value = `Remote: ${cleanRemoteId}`;
          isRemoteConnection.value = true;
          await showSignIn();
          return;
        } catch (error) {
          // Fall through to show selection screen
        }
      } else if (storedRemoteId) {
        setRemoteIdFromString(storedRemoteId);
      }

      step.value = "select-mode";
      return;
    }

    // 1. If hosted with API, try connecting to current host first
    if (isHostedWithAPI.value || currentHostConnected) {
      connectionStatusMessage.value = t(
        "login.checking_local",
        "Checking local server...",
      );

      const storedToken = authManager.getToken();
      const localWsUrl = getWebSocketUrlFromLocation();

      if (currentHostConnected || (await tryConnect(localWsUrl, 3000))) {
        const address =
          window.location.origin + window.location.pathname.replace(/\/$/, "");
        serverAddress.value = address;

        if (!currentHostConnected) {
          emit("local-connect", address);
        }

        const apiConnected =
          currentHostConnected || (await waitForApiConnection());
        if (apiConnected && isIngressMode.value) {
          if (await tryIngressAuth()) {
            return; // Success - App.vue will take over
          }

          console.error("[Login] Ingress authentication failed");
          connectionError.value = t(
            "login.error_ingress_failed",
            "Couldn't sign in through Home Assistant",
          );
          step.value = "error";
          return;
        }

        rememberServerAddress(address);

        if (apiConnected) {
          const pendingGuestAuthResult = await tryPendingGuestAuth();
          if (pendingGuestAuthResult !== "none") {
            return;
          }

          if (storedToken) {
            const storedTokenAuth = await tryStoredTokenAuth();
            if (storedTokenAuth !== "failed") return;
          }
        }

        // Show login form for this server
        try {
          const url = new URL(address);
          connectedServerName.value = url.hostname;
        } catch {
          connectedServerName.value = address;
        }
        await showSignIn();
        return;
      }
    }

    // 2. Try stored server address + token (for development mode)
    const storedAddress = getStoredServerAddress();
    const storedToken = authManager.getToken();

    if (storedAddress && storedToken) {
      connectionStatusMessage.value = t(
        "login.connecting_to_saved",
        "Connecting to saved server...",
      );

      const wsUrl = buildWebSocketUrl(storedAddress);
      if (await tryConnect(wsUrl)) {
        serverAddress.value = storedAddress;

        emit("local-connect", storedAddress);
        rememberServerAddress(storedAddress);

        if (await waitForApiConnection()) {
          const pendingGuestAuthResult = await tryPendingGuestAuth();
          if (pendingGuestAuthResult !== "none") {
            return;
          }

          const storedTokenAuth = await tryStoredTokenAuth();
          if (storedTokenAuth !== "failed") return;
        }

        // Token auth failed, show login form for this server
        try {
          const url = new URL(storedAddress);
          connectedServerName.value = url.hostname;
        } catch {
          connectedServerName.value = storedAddress;
        }
        await showSignIn();
        return;
      }
    }

    // 3. Try stored server address without token (show login form)
    if (storedAddress) {
      connectionStatusMessage.value = t(
        "login.connecting_to_saved",
        "Connecting to saved server...",
      );

      const wsUrl = buildWebSocketUrl(storedAddress);
      if (await tryConnect(wsUrl)) {
        serverAddress.value = storedAddress;
        await performLocalConnect(storedAddress);
        return;
      }
    }

    // 4. Try stored remote ID + token (auto-connect remote)
    const storedRemoteId = signInRemoteId || getStoredRemoteId();
    const hasPendingJoinCode =
      sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY) !== null;
    if (storedRemoteId && storedToken && !hasPendingJoinCode) {
      connectionStatusMessage.value = t(
        "login.connecting_remote",
        "Connecting to remote server...",
      );
      setRemoteIdFromString(storedRemoteId);

      try {
        const cleanRemoteId = storedRemoteId.trim().toUpperCase();
        const transport = await connectRemote(cleanRemoteId);
        if (!transport) return;

        emit("connected", transport);

        if (await waitForApiConnection()) {
          const storedTokenAuth = await tryStoredTokenAuth();
          if (storedTokenAuth !== "failed") return;
        }

        // Token auth failed, show login form
        connectedServerName.value = `Remote: ${cleanRemoteId}`;
        isRemoteConnection.value = true;
        await showSignIn();
        return;
      } catch {
        // Fall through to show selection screen
      }
    } else if (storedRemoteId) {
      setRemoteIdFromString(storedRemoteId);
    }

    // 5. Try the server address set for the dev server (show login form)
    const devServerAddress = import.meta.env.DEV
      ? import.meta.env.VITE_MA_SERVER_URL
      : undefined;
    if (
      devServerAddress &&
      !storedAddress &&
      !storedRemoteId &&
      !hasGuestConnectionContext()
    ) {
      connectionStatusMessage.value = t(
        "login.connecting_to_server",
        "Connecting to server...",
      );

      // an address that is no valid URL makes the WebSocket constructor throw
      const reachable = await tryConnect(
        buildWebSocketUrl(devServerAddress),
      ).catch(() => false);
      if (reachable) {
        serverAddress.value = devServerAddress;
        await performLocalConnect(devServerAddress);
        return;
      }
    }

    // 6. No auto-connect possible, show selection screen
    step.value = "select-mode";
  };

  /**
   * Try to authenticate with stored token after connection
   *
   * A token stored for another server is left alone, as if none is stored.
   *
   * :param token: Token to use instead of the stored one; passing it also skips
   *     the cleanup of a rejected stored session.
   * :return: The outcome; only "failed" leaves the caller anything to do, as
   *     every other outcome has already taken over the tab.
   */
  const tryStoredTokenAuth = async (
    token?: string,
  ): Promise<StoredTokenAuthResult> => {
    const authToken =
      token || authManager.getTokenFor(getCurrentConnectionIdentity());
    if (!authToken) {
      return "failed";
    }

    try {
      connectionStatusMessage.value = t(
        "login.authenticating",
        "Authenticating...",
      );

      const result = await api.authenticateWithToken(authToken);
      emit("authenticated", { token: authToken, user: result.user });
      return "authenticated";
    } catch (error) {
      // a blip says nothing about token validity; reconnect flow will retry
      if (token || error instanceof ConnectionLostError) return "failed";

      const ended = authManager.endRejectedGuestSession();
      switch (ended.outcome) {
        case "no-guest-session":
          authManager.clearAuth();
          return "failed";
        case "own-session-restored":
          return "reloading";
        case "ended":
          showGuestSessionEnded(ended.kind);
          return "guest-session-ended";
      }
    }
  };

  /**
   * Try to authenticate in ingress mode (no credentials needed)
   */
  const tryIngressAuth = async (): Promise<boolean> => {
    const user = await getIngressUser();
    if (!user) return false;

    emit("authenticated", { user });
    return true;
  };

  return { autoConnect };
}
