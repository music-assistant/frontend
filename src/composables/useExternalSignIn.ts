import { claimHomeAssistantMainWindow } from "@/helpers/embedded";
import {
  canReturnExternalLogin,
  type ExternalLoginResult,
  getExternalLoginReturnPath,
  savePendingExternalLogin,
} from "@/helpers/external_login";
import {
  canCreateCodeChallenge,
  createCodeChallenge,
  createCodeVerifier,
} from "@/helpers/pkce";
import { isWebUrl } from "@/helpers/utils";
import { api } from "@/plugins/api";
import type {
  AuthProvider,
  ServerInfoMessage,
  User,
} from "@/plugins/api/interfaces";
import { remoteConnectionManager } from "@/plugins/remote";
import { computed, type Ref, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

export const HOME_ASSISTANT_PROVIDER_ID = "homeassistant";

/** What the login page shares with its external sign-ins. */
export interface ExternalSignInOptions {
  // the app is, or is getting, connected over Remote Access
  isRemoteConnection: Readonly<Ref<boolean>>;
  // set while a sign-in runs; stays set once it succeeded
  isAuthenticating: Ref<boolean>;
  // why starting a sign-in failed
  loginError: Ref<string | null>;
  connectionStatusMessage: Ref<string>;
  // connects to the server a sign-in was started on, unless already connected
  // to it; without a remote ID that is the server of this page. Shows why and
  // resolves to false when that fails
  connect: (remoteId?: string) => Promise<boolean>;
  onAuthenticated: (credentials: { token: string; user: User }) => void;
  // called when a returned sign-in is refused, with the connection still up
  onRefused: (error: unknown) => Promise<void>;
}

/**
 * The sign-in methods of the connected server, and signing in with one that
 * redirects the browser to its identity provider.
 *
 * :param options: The state and callbacks of the login page.
 */
export function useExternalSignIn(options: ExternalSignInOptions) {
  const {
    isRemoteConnection,
    isAuthenticating,
    loginError,
    connectionStatusMessage,
  } = options;
  const { t } = useI18n();
  const router = useRouter();

  const authProviders = ref<AuthProvider[]>([]);
  // Without a return to the remote app it returns to the server itself, which a
  // remote connection can only reach through the server's External URL.
  const hasHomeAssistantAuth = computed(
    () =>
      !!findProvider(HOME_ASSISTANT_PROVIDER_ID) &&
      (!isRemoteConnection.value ||
        canReturnToRemoteApp(HOME_ASSISTANT_PROVIDER_ID) ||
        !!api.serverInfo.value?.external_url),
  );
  // The methods to offer a button for, in the server's order. Only Home
  // Assistant can return to the remote app.
  const signInMethods = computed(() =>
    authProviders.value.filter((provider) =>
      provider.provider_id === HOME_ASSISTANT_PROVIDER_ID
        ? hasHomeAssistantAuth.value
        : provider.requires_redirect && !isRemoteConnection.value,
    ),
  );
  // the provider_id of the method being signed in with, from its start on
  const startedProviderId = ref<string | null>(null);

  /** Load the sign-in methods of the connected server into authProviders. */
  const fetchAuthProviders = async () => {
    try {
      // First, check if server info has auth provider hints
      const serverInfo = api.serverInfo.value;
      if (
        serverInfo &&
        "auth_providers" in serverInfo &&
        (serverInfo as ServerInfoMessage & { auth_providers?: AuthProvider[] })
          .auth_providers
      ) {
        authProviders.value = (
          serverInfo as ServerInfoMessage & { auth_providers: AuthProvider[] }
        ).auth_providers;
        console.debug(
          "[Login] Auth providers from serverInfo:",
          authProviders.value,
        );
        return;
      }

      // Try to fetch auth providers (may require auth on some servers)
      const providers = await api.sendCommand<AuthProvider[]>("auth/providers");
      authProviders.value = providers || [];
    } catch {
      // Auth providers fetch failed - this is expected if server requires auth first
      authProviders.value = [];
    }
  };

  /**
   * Send the browser to the identity provider of a sign-in method.
   *
   * A sign-in that can't be started leaves its reason in loginError.
   *
   * :param providerId: The provider_id of the method to sign in with.
   */
  const startExternalLogin = async (providerId: string) => {
    isAuthenticating.value = true;
    startedProviderId.value = providerId;
    loginError.value = null;

    try {
      const remoteId = canReturnToRemoteApp(providerId)
        ? remoteConnectionManager.currentRemoteId.value
        : null;
      const returnsToServer = canReturnToServer(providerId);
      const verifier =
        remoteId || returnsToServer ? createCodeVerifier() : undefined;
      const response = await api.startAuthorization(
        providerId,
        // the server adds the code to this query, so the current one stays out
        returnsToServer
          ? window.location.origin + window.location.pathname
          : window.location.href,
        verifier
          ? {
              code_challenge: await createCodeChallenge(verifier),
              redirect_target: returnsToServer ? "server" : "app",
            }
          : undefined,
      );

      const authorizationUrl = response.authorization_url;
      if (!isWebUrl(authorizationUrl)) {
        throw new Error(response.error || "Invalid response from server");
      }
      if (verifier && response.state) {
        savePendingExternalLogin(response.state, {
          verifier,
          remoteId: remoteId ?? undefined,
          returnPath: getExternalLoginReturnPath(),
          createdAt: Date.now(),
        });
      }

      if (providerId === HOME_ASSISTANT_PROVIDER_ID) {
        // In a Home Assistant Webpage dashboard, make its sign-in page read
        // its own URL rather than the dashboard's.
        claimHomeAssistantMainWindow();
      }
      window.location.replace(authorizationUrl);
    } catch (error) {
      console.error(`[Login] Failed to start sign-in ${providerId}:`, error);
      loginError.value =
        error instanceof Error ? error.message : startErrorMessage(providerId);
      isAuthenticating.value = false;
      startedProviderId.value = null;
    }
  };

  /**
   * Complete a sign-in that its identity provider returned to this app with.
   *
   * Connects to the server the sign-in was started on, unless already connected
   * to it, and signs in; a failed sign-in is handed to onRefused. A sign-in on
   * a direct connection then goes back to the page it was started on.
   *
   * :param result: The returned sign-in.
   */
  const completeExternalLogin = async (result: ExternalLoginResult) => {
    isAuthenticating.value = true;
    startedProviderId.value = null;
    loginError.value = null;

    const { remoteId, returnPath, verifier } = result.pending;
    if (!(await options.connect(remoteId))) {
      isAuthenticating.value = false;
      return;
    }

    try {
      if ("error" in result) throw new Error(result.error);
      connectionStatusMessage.value = t(
        "login.authenticating",
        "Authenticating...",
      );
      const exchange = await api.exchangeAuthCode(
        result.state,
        result.code,
        verifier,
      );
      if (!exchange.success || !exchange.access_token) {
        throw new Error(exchange.error || "Invalid response from server");
      }
      const { user } = await api.authenticateWithToken(exchange.access_token);
      options.onAuthenticated({ token: exchange.access_token, user });
    } catch (error) {
      await options.onRefused(error);
    }
    // the callback page of the remote app already returned to that path
    if (!remoteId) restoreReturnPath(returnPath);
  };

  return {
    authProviders,
    hasHomeAssistantAuth,
    signInMethods,
    startedProviderId,
    fetchAuthProviders,
    startExternalLogin,
    completeExternalLogin,
  };

  function findProvider(providerId: string): AuthProvider | undefined {
    return authProviders.value.find((p) => p.provider_id === providerId);
  }

  function startErrorMessage(providerId: string): string {
    return providerId === HOME_ASSISTANT_PROVIDER_ID
      ? t(
          "login.error_oauth_failed",
          "Failed to start Home Assistant authentication.",
        )
      : t(
          "login.error_sign_in_start_failed",
          "Couldn't start the sign-in. Please try again.",
        );
  }

  // A provider can return to the remote app itself when it is reachable from
  // the internet, which then completes the sign-in (completeExternalLogin).
  function canReturnToRemoteApp(providerId: string): boolean {
    return (
      isRemoteConnection.value &&
      !!findProvider(providerId)?.supports_remote_app &&
      canReturnExternalLogin()
    );
  }

  // On a direct connection the server returns to this page with a one-time code,
  // which only a page that can create a challenge can complete.
  function canReturnToServer(providerId: string): boolean {
    return (
      !isRemoteConnection.value &&
      providerId !== HOME_ASSISTANT_PROVIDER_ID &&
      canCreateCodeChallenge() &&
      isWebUrl(window.location.origin)
    );
  }

  function restoreReturnPath(returnPath: string): void {
    const url = new URL(window.location.origin + returnPath);
    window.history.replaceState(window.history.state, "", url.href);
    // not awaited: a route that needs a scope waits until the app is signed in
    void router.replace(url.hash.slice(1) || "/");
  }
}
