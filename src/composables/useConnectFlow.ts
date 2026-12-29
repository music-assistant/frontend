import { useAutoConnect } from "@/composables/login/useAutoConnect";
import {
  type LoginEmit,
  useConnectState,
} from "@/composables/login/useConnectState";
import { useDashboardConnect } from "@/composables/login/useDashboardConnect";
import { useGuestJoin } from "@/composables/login/useGuestJoin";
import { useHostingContext } from "@/composables/login/useHostingContext";
import { usePasskeyAutofill } from "@/composables/login/usePasskeyAutofill";
import { usePasskeySignIn } from "@/composables/login/usePasskeySignIn";
import { useSignInStep } from "@/composables/login/useSignInStep";
import { useExternalSignIn } from "@/composables/useExternalSignIn";
import { listenForExternalLogin } from "@/helpers/external_login";
import { preventAutoLaunch } from "@/helpers/login_page";
import {
  PENDING_JOIN_CODE_STORAGE_KEY,
  PENDING_JOIN_TYPE_STORAGE_KEY,
} from "@/helpers/guest_session";
import type { PickedPasskey } from "@/helpers/passkeys";
import { PASSKEY_LOGIN_METHOD } from "@/helpers/sign_in_methods";
import {
  getStoredServerAddress,
  rememberRemoteId,
  rememberServerAddress,
} from "@/helpers/remembered_connection";
import {
  connectRemote,
  waitForApiConnection,
} from "@/helpers/server_connection";
import { api, ConnectionState } from "@/plugins/api";
import type { User } from "@/plugins/api/interfaces";
import { remoteConnectionManager } from "@/plugins/remote";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

/**
 * Connecting the login page to a server and signing in there.
 *
 * Tries every remembered or linked way to connect once the page is mounted, and
 * follows the connection from then on; `step` is the screen to show.
 *
 * :param emit: The events of the login page.
 */
export function useConnectFlow(emit: LoginEmit) {
  const { t } = useI18n();
  const hosting = useHostingContext();
  const { isIngressMode, isHostedWithAPI, checkIfHostedWithAPI } = hosting;
  const state = useConnectState();
  const {
    step,
    serverAddress,
    remoteId,
    remoteIdComplete,
    isConnecting,
    connectionError,
    connectionErrorTitle,
    connectionErrorDetail,
    connectionErrorReasons,
    connectionStatusMessage,
    isRemoteConnection,
    connectedServerName,
    setRemoteIdFromString,
  } = state;

  // Login state
  const username = ref("");
  const password = ref("");
  const isAuthenticating = ref(false);
  // why the server refused the username and password
  const passwordError = ref<string | null>(null);
  // why a sign-in with an identity provider failed
  const loginError = ref<string | null>(null);

  // Auth providers state
  const externalSignIn = useExternalSignIn({
    isRemoteConnection,
    isAuthenticating,
    loginError,
    connectionStatusMessage,
    connect: (remoteId) => connectForExternalLogin(remoteId),
    onAuthenticated: (credentials) => emit("authenticated", credentials),
    onRefused: async (error) => {
      console.error("[Login] Sign-in refused:", error);
      passwordError.value = null;
      loginError.value = getAuthenticationErrorMessage(error);
      isAuthenticating.value = false;
      await fetchAuthProviders();
      showLogin();
    },
  });
  const {
    authProviders,
    signInMethods,
    passkeyWorksHere,
    startedProviderId,
    isOpenInBrowser,
    fetchAuthProviders,
    startExternalLogin,
    cancelExternalLogin,
    setLinkAside,
    completeExternalLogin,
  } = externalSignIn;
  const { startPasskeySignIn } = usePasskeySignIn({
    isAuthenticating,
    startedProviderId,
    loginError,
    onAuthenticated: (credentials) => emit("authenticated", credentials),
  });
  // whether one of the buttons asks for a passkey here
  const canAskForPasskey = computed(
    () =>
      passkeyWorksHere.value &&
      signInMethods.value.some(
        (method) => method.provider_id === PASSKEY_LOGIN_METHOD,
      ),
  );
  const {
    showPasswordForm,
    isDeciding,
    showLogin,
    showSignIn,
    continueToLogin,
    stopAutoLaunch,
  } = useSignInStep({
    state,
    externalSignIn,
    isAuthenticating,
    canAskForPasskey,
    signInWith: (providerId) => signInWith(providerId),
  });

  usePasskeyAutofill({
    // where the page shows the username and a button that asks for a passkey here
    isOffered: computed(
      () =>
        step.value === "login" &&
        showPasswordForm.value &&
        canAskForPasskey.value &&
        // the step can show before the prompt that opens by itself got its turn
        !isDeciding.value &&
        !isAuthenticating.value,
    ),
    onPicked: (passkey) => signInWith(PASSKEY_LOGIN_METHOD, passkey),
  });

  const guestJoin = useGuestJoin({
    state,
    emit,
    isIngressMode,
    getIngressUser,
  });
  const { tryPendingGuestAuth, restoreGuestSessionEnded } = guestJoin;
  const dashboard = useDashboardConnect({
    state,
    emit,
    tryGuestCodeAuth: guestJoin.tryGuestCodeAuth,
  });
  const { handleConnectionError, cancelPendingConnection } = dashboard;
  const { autoConnect } = useAutoConnect({
    state,
    emit,
    hosting,
    guestJoin,
    dashboard,
    externalSignIn: { setLinkAside, completeExternalLogin },
    showSignIn,
    getIngressUser,
    performLocalConnect: (address) => performLocalConnect(address),
  });

  /**
   * Connect to local server (from UI)
   */
  const connectToLocal = async () => {
    // If hosted with API, connect to current host
    if (isHostedWithAPI.value) {
      const address =
        window.location.origin + window.location.pathname.replace(/\/$/, "");
      await performLocalConnect(address);
      return;
    }

    // Otherwise use the server address input
    if (!serverAddress.value.trim()) return;
    await performLocalConnect(serverAddress.value.trim());
  };

  /**
   * Connect to remote server
   */
  const connectToRemote = async () => {
    if (!remoteIdComplete.value) return;

    isConnecting.value = true;
    connectionError.value = null;
    connectionErrorTitle.value = null;
    connectionErrorDetail.value = null;
    isRemoteConnection.value = true;
    step.value = "connecting";
    connectionStatusMessage.value = t(
      "login.connecting_to_signaling",
      "Connecting to signaling server...",
    );

    try {
      const cleanRemoteId = remoteId.value.trim().toUpperCase();
      if (sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY)) {
        sessionStorage.setItem(PENDING_JOIN_TYPE_STORAGE_KEY, "remote");
      }
      connectionStatusMessage.value = t(
        "login.finding_server",
        "Finding your server...",
      );

      const transport = await connectRemote(cleanRemoteId);
      if (!transport) return;

      connectionStatusMessage.value = t(
        "login.establishing_secure",
        "Establishing secure connection...",
      );

      rememberRemoteId(cleanRemoteId);

      // Connection established, emit connected event
      emit("connected", transport);

      // Wait for API to be ready
      if (!(await waitForApiConnection())) {
        throw new Error("Failed to establish API connection");
      }

      if (sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY)) {
        connectionStatusMessage.value = t(
          "login.joining_party",
          "Joining party...",
        );
      }
      const pendingGuestAuthResult = await tryPendingGuestAuth();
      if (pendingGuestAuthResult !== "none") {
        if (pendingGuestAuthResult === "authenticated") {
          return; // Success - App.vue will handle redirect
        }
        if (pendingGuestAuthResult === "failed") return;
      }

      connectedServerName.value = `Remote: ${cleanRemoteId}`;
      await showSignIn();
    } catch (error) {
      console.error("[Login] Remote connection failed:", error);
      connectionError.value =
        error instanceof Error
          ? error.message
          : t("login.error_unknown", "Unknown error occurred");
      step.value = "error";
    } finally {
      isConnecting.value = false;
    }
  };

  const login = async () => {
    if (!username.value.trim() || !password.value.trim()) return;

    isAuthenticating.value = true;
    passwordError.value = null;
    loginError.value = null;

    emit("authenticated", {
      username: username.value.trim(),
      password: password.value,
    });
  };

  /**
   * Sign in with a method other than the password, as its button does.
   *
   * :param providerId: The provider_id of the method.
   * :param passkey: The passkey, when the user already picked one.
   */
  const signInWith = (providerId: string, passkey?: PickedPasskey) => {
    passwordError.value = null;
    // the user chose a method here, so none opens by itself in this tab anymore
    preventAutoLaunch();
    return providerId === PASSKEY_LOGIN_METHOD && passkeyWorksHere.value
      ? startPasskeySignIn(passkey)
      : startExternalLogin(providerId);
  };

  /**
   * Handle authentication error from App.vue
   * This is called when the actual authentication fails in App.vue
   */
  const handleAuthenticationError = (error: unknown) => {
    console.error("[Login] Authentication failed:", error);
    passwordError.value = getAuthenticationErrorMessage(error);
    isAuthenticating.value = false;
  };

  const goBack = () => {
    cancelExternalLogin();
    remoteConnectionManager.disconnect();
    api.disconnect();
    step.value = "select-mode";
    passwordError.value = null;
    loginError.value = null;
    username.value = "";
    password.value = "";
    authProviders.value = [];
    connectedServerName.value = null;
    isRemoteConnection.value = false;
  };

  const cancelConnection = () => {
    cancelPendingConnection();
    remoteConnectionManager.disconnect();
    api.disconnect();
    isConnecting.value = false;
    step.value = "select-mode";
  };

  const retry = () => {
    connectionError.value = null;
    connectionErrorTitle.value = null;
    connectionErrorDetail.value = null;
    connectionErrorReasons.value = [];
    remoteConnectionManager.disconnect();
    api.disconnect();
    step.value = "select-mode";
  };

  /**
   * Perform local connection
   */
  const performLocalConnect = async (address: string) => {
    isConnecting.value = true;
    connectionError.value = null;
    connectionErrorTitle.value = null;
    connectionErrorDetail.value = null;
    isRemoteConnection.value = false;
    step.value = "connecting";
    connectionStatusMessage.value = t(
      "login.connecting_to_server",
      "Connecting to server...",
    );

    try {
      if (sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY)) {
        sessionStorage.setItem(PENDING_JOIN_TYPE_STORAGE_KEY, "local");
      }
      // Emit event to let App.vue handle the actual connection
      emit("local-connect", address);

      rememberServerAddress(address);

      // Wait for the WebSocket connection to establish
      const connected = await waitForApiConnection();
      if (!connected) {
        throw new Error("Connection timeout - server not responding");
      }

      const pendingGuestAuthResult = await tryPendingGuestAuth();
      if (pendingGuestAuthResult !== "none") {
        return;
      }

      // Extract server name from address for display
      try {
        const url = new URL(address);
        connectedServerName.value = url.hostname;
      } catch {
        connectedServerName.value = address;
      }

      await showSignIn();
    } catch (error) {
      console.error("[Login] Local connection failed:", error);
      connectionError.value =
        error instanceof Error
          ? error.message
          : t("login.error_unknown", "Unknown error occurred");
      step.value = "error";
    } finally {
      isConnecting.value = false;
    }
  };

  /**
   * Connect to the server an external sign-in was started on, unless already
   * connected to it; a failed connection shows the error step.
   *
   * :param remoteId: The remote ID of that server, or undefined for the server
   *     this page connects to directly.
   * :return: Whether the app is connected to it.
   */
  const connectForExternalLogin = async (
    remoteId?: string,
  ): Promise<boolean> => {
    try {
      if (!remoteId) {
        await connectDirectForExternalLogin();
        return true;
      }

      setRemoteIdFromString(remoteId);
      isRemoteConnection.value = true;
      connectedServerName.value = `Remote: ${remoteId}`;
      if (
        !api.serverInfo.value ||
        remoteConnectionManager.currentRemoteId.value !== remoteId
      ) {
        // a tab still on another server lets go of it first, like goBack
        remoteConnectionManager.disconnect();
        api.disconnect();
        step.value = "connecting";
        connectionStatusMessage.value = t(
          "login.connecting_remote",
          "Connecting to remote server...",
        );
        const transport = await connectRemote(remoteId);
        if (!transport) return false;
        emit("connected", transport);
        if (!(await waitForApiConnection())) {
          throw new Error("Failed to establish API connection");
        }
      }
      return true;
    } catch (error) {
      console.error("[Login] Connection for a sign-in failed:", error);
      connectionError.value =
        error instanceof Error
          ? error.message
          : t("login.error_unknown", "Unknown error occurred");
      step.value = "error";
      return false;
    }
  };

  const getAuthenticationErrorMessage = (error: unknown): string => {
    // Extract error message from different error types
    let errorMessage: string;
    if (error instanceof Error) {
      errorMessage = error.message;
    } else if (typeof error === "string") {
      errorMessage = error;
    } else if (
      error &&
      typeof error === "object" &&
      "message" in error &&
      typeof (error as Record<string, unknown>).message === "string"
    ) {
      errorMessage = (error as Record<string, string>).message;
    } else if (
      error &&
      typeof error === "object" &&
      "details" in error &&
      typeof (error as Record<string, unknown>).details === "string"
    ) {
      errorMessage = (error as Record<string, string>).details;
    } else {
      errorMessage = t(
        "login.error_login_failed",
        "Login failed. Please check your credentials.",
      );
    }

    return errorMessage;
  };

  // Watch for connection state changes from App.vue
  watch(
    () => api.state.value,
    (connectionState, previousState) => {
      // An ended guest session is terminal until the guest rejoins or leaves:
      // connection churn must not replace the explanation with a sign-in form.
      if (step.value === "guest-ended") return;

      if (connectionState === ConnectionState.RECONNECTING) {
        step.value = "reconnecting";
      } else if (connectionState === ConnectionState.AUTHENTICATING) {
        // Show connecting state during authentication
        step.value = "connecting";
      } else if (connectionState === ConnectionState.AUTH_REQUIRED) {
        // A guest whose session the server dropped has no credentials to offer;
        // App.vue records what ended so this can say so instead.
        if (restoreGuestSessionEnded()) return;
        // In Ingress mode, we should never show the login form
        // The authentication is automatic via HA proxy headers
        if (!isIngressMode.value) {
          // Auth is required - show select-mode to let user login
          // BUT: don't kick back to select-mode if we're in the login flow
          // (this happens when login fails - handleAuthenticationError will show the error)
          // Check for both 'login' and 'connecting' steps since AUTHENTICATING changes step to 'connecting'
          if (
            step.value !== "login" &&
            step.value !== "new-server" &&
            step.value !== "connecting"
          ) {
            step.value = "select-mode";
          } else {
            // Go back to login step to show the error
            showLogin();
          }
        } else {
          // In Ingress mode, stay on reconnecting screen
          // App.vue will handle the re-authentication
          step.value = "reconnecting";
        }
      } else if (
        (connectionState === ConnectionState.CONNECTED ||
          connectionState === ConnectionState.AUTHENTICATED) &&
        step.value === "auto-connect" &&
        previousState === undefined
      ) {
        // Mounted into a reconnect already in flight: show what a mount at RECONNECTING would.
        step.value = "reconnecting";
      } else if (
        connectionState === ConnectionState.FAILED ||
        connectionState === ConnectionState.DISCONNECTED
      ) {
        // Connection failed or disconnected
        if (
          step.value === "reconnecting" &&
          api.state.value !== ConnectionState.AUTHENTICATED
        ) {
          // In Ingress mode, don't show select-mode on reconnect failure
          if (!isIngressMode.value) {
            // Show select-mode if we were reconnecting and auth failed
            step.value = "select-mode";
          }
        }
      }
    },
    { immediate: true },
  );

  // A sign-in that finished in another tab is handed to this one
  const stopExternalLoginListener = listenForExternalLogin((result) => {
    if (!setLinkAside(result)) void completeExternalLogin(result);
  });
  onUnmounted(stopExternalLoginListener);

  // Start auto-connect on mount; any other mount-time state is a reconnect
  // already under way (its own transport is live), handled above instead.
  onMounted(() => {
    if (
      api.state.value === ConnectionState.DISCONNECTED ||
      api.state.value === ConnectionState.FAILED
    ) {
      autoConnect();
    }
  });

  return {
    ...state,
    ...hosting,
    username,
    password,
    isAuthenticating,
    passwordError,
    loginError,
    signInMethods,
    showPasswordForm,
    startedProviderId,
    isOpenInBrowser,
    guestSessionEndedKind: guestJoin.guestSessionEndedKind,
    dismissGuestSessionEnded: guestJoin.dismissGuestSessionEnded,
    connectToLocal,
    connectToRemote,
    login,
    signInWith,
    continueToLogin,
    stopAutoLaunch,
    goBack,
    cancelConnection,
    retry,
    handleAuthenticationError,
    handleConnectionError,
  };

  /** Connect to the server that serves this page, else to the last used address. */
  async function connectDirectForExternalLogin(): Promise<void> {
    isRemoteConnection.value = false;
    step.value = "connecting";
    connectionStatusMessage.value = t(
      "login.connecting_to_server",
      "Connecting to server...",
    );

    isHostedWithAPI.value = await checkIfHostedWithAPI();
    const address = isHostedWithAPI.value
      ? window.location.origin + window.location.pathname.replace(/\/$/, "")
      : getStoredServerAddress();
    if (!address) {
      throw new Error(t("login.connection_failed", "Connection failed"));
    }
    serverAddress.value = address;
    try {
      connectedServerName.value = new URL(address).hostname;
    } catch {
      connectedServerName.value = address;
    }

    emit("local-connect", address);
    if (!(await waitForApiConnection())) {
      throw new Error(t("login.connection_failed", "Connection failed"));
    }
  }

  async function getIngressUser(): Promise<User | undefined> {
    try {
      connectionStatusMessage.value = t(
        "login.authenticating",
        "Authenticating...",
      );
      return (await api.getCurrentUserInfo()) || undefined;
    } catch {
      return undefined;
    }
  }
}
