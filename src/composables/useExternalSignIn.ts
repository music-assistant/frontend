import { claimHomeAssistantMainWindow } from "@/helpers/embedded";
import {
  canReturnExternalLogin,
  type ExternalLoginResult,
  getExternalLoginReturnPath,
  keepReturnedLink,
  savePendingExternalLogin,
} from "@/helpers/external_login";
import { createCodeChallenge, createCodeVerifier } from "@/helpers/pkce";
import {
  getRefusedSignInText,
  getSignInErrorText,
} from "@/helpers/sign_in_errors";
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

/** How a sign-in that the app completes itself is started. */
export interface ExternalAuthorizationOptions {
  // where it returns to: this page, or the remote app over Remote Access;
  // without it the page gets the login token
  redirectTarget?: "server" | "app";
  // links the account to the signed-in user instead of signing a user in
  purpose?: "link";
  // keeps the browser on this page once it is aborted
  signal?: AbortSignal;
}

/** What the login page shares with its external sign-ins. */
export interface ExternalSignInOptions {
  // the app is, or is getting, connected over Remote Access
  isRemoteConnection: Readonly<Ref<boolean>>;
  // set while a sign-in runs; stays set once it succeeded
  isAuthenticating: Ref<boolean>;
  // why a sign-in with an identity provider could not be started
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
 * Return whether a sign-in on a direct connection can return to this page with
 * a one-time code, which the server only sends to a web address.
 */
export function canReturnToThisPage(): boolean {
  return isWebUrl(window.location.origin);
}

/**
 * Return whether a sign-in over Remote Access can return to the remote app.
 *
 * :param provider: The sign-in method, which has to be reachable from the
 *     internet.
 */
export function canReturnToRemoteApp(provider?: AuthProvider): boolean {
  return !!provider?.supports_remote_app && canReturnExternalLogin();
}

/**
 * Send the browser to the identity provider of a sign-in method.
 *
 * Rejects with the reason when the sign-in can't be started.
 *
 * :param providerId: The provider_id of the method.
 * :param options: How the app completes the sign-in, and what it is for.
 */
export async function openIdentityProvider(
  providerId: string,
  { redirectTarget, purpose, signal }: ExternalAuthorizationOptions = {},
): Promise<void> {
  const verifier = redirectTarget ? createCodeVerifier() : undefined;
  const response = await api.startAuthorization(
    providerId,
    // the server adds the code to this query, so the current one stays out
    redirectTarget === "server"
      ? window.location.origin + window.location.pathname
      : window.location.href,
    verifier && redirectTarget
      ? {
          code_challenge: createCodeChallenge(verifier),
          redirect_target: redirectTarget,
          ...(purpose && { purpose }),
        }
      : undefined,
  );
  if (signal?.aborted) return;

  const authorizationUrl = response.authorization_url;
  if (!isWebUrl(authorizationUrl)) {
    throw new Error(
      getSignInErrorText(response.translation_key, response.error) ||
        "Invalid response from server",
    );
  }
  if (verifier && response.state) {
    savePendingExternalLogin(response.state, {
      verifier,
      remoteId:
        redirectTarget === "app"
          ? (remoteConnectionManager.currentRemoteId.value ?? undefined)
          : undefined,
      returnPath: getExternalLoginReturnPath(),
      createdAt: Date.now(),
      purpose,
    });
  }

  if (providerId === HOME_ASSISTANT_PROVIDER_ID) {
    // In a Home Assistant Webpage dashboard, make its sign-in page read
    // its own URL rather than the dashboard's.
    claimHomeAssistantMainWindow();
  }
  window.location.replace(authorizationUrl);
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
  // whether everyone can sign in with a password; administrators always can
  const passwordEnabled = ref(true);
  // the method the login page opens by itself, null for none
  const autoLaunchProviderId = ref<string | null>(null);
  // Without a return to the remote app it returns to the server itself, which a
  // remote connection can only reach through the server's External URL.
  const hasHomeAssistantAuth = computed(
    () =>
      !!findProvider(HOME_ASSISTANT_PROVIDER_ID) &&
      (!isRemoteConnection.value ||
        canReturnToRemoteApp(findProvider(HOME_ASSISTANT_PROVIDER_ID)) ||
        !!api.serverInfo.value?.external_url),
  );
  // The methods to offer a button for, in the server's order. Over Remote Access
  // the identity provider has to be able to return to the remote app.
  const signInMethods = computed(() =>
    authProviders.value.filter((provider) =>
      provider.provider_id === HOME_ASSISTANT_PROVIDER_ID
        ? hasHomeAssistantAuth.value
        : provider.requires_redirect &&
          (!isRemoteConnection.value || canReturnToRemoteApp(provider)),
    ),
  );
  // the provider_id of the method being signed in with, from its start on
  const startedProviderId = ref<string | null>(null);
  let startedSignIn: AbortController | undefined;

  /**
   * Load the sign-in methods of the connected server into authProviders, and
   * what the login page does with them.
   */
  const fetchAuthProviders = async () => {
    try {
      const options = await api.getSignInOptions({ suppressGlobalError: true });
      authProviders.value = options.methods.filter(
        (method) => method.available,
      ) as AuthProvider[];
      passwordEnabled.value = options.password_enabled;
      autoLaunchProviderId.value = options.auto_launch_provider_id;
      return;
    } catch {
      // a server without a sign-in policy doesn't know the command
      passwordEnabled.value = true;
      autoLaunchProviderId.value = null;
    }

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
    const { signal } = (startedSignIn = new AbortController());

    try {
      await openIdentityProvider(providerId, {
        redirectTarget: getRedirectTarget(providerId),
        signal,
      });
    } catch (error) {
      if (signal.aborted) return;
      console.error(`[Login] Failed to start sign-in ${providerId}:`, error);
      loginError.value =
        error instanceof Error ? error.message : startErrorMessage(providerId);
      isAuthenticating.value = false;
      startedProviderId.value = null;
    }
  };

  /** Stop a started sign-in for as long as the browser is still on this page. */
  const cancelExternalLogin = () => {
    if (!startedSignIn) return;
    startedSignIn.abort();
    startedSignIn = undefined;
    // the browser can already be on its way to the identity provider
    window.stop();
    isAuthenticating.value = false;
    startedProviderId.value = null;
  };

  /**
   * Set a returned link aside for the page it was started on.
   *
   * That page completes it once the app is signed in again. A link on a direct
   * connection goes back to that page first.
   *
   * :param result: The returned sign-in.
   * :return: Whether it was started to link an account; any other sign-in is
   *     left for completeExternalLogin.
   */
  const setLinkAside = (result: ExternalLoginResult): boolean => {
    const { purpose, remoteId, returnPath } = result.pending;
    if (purpose !== "link") return false;
    keepReturnedLink(result);
    if (!remoteId) restoreReturnPath(returnPath);
    return true;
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
      if ("error" in result) {
        throw new Error(getRefusedSignInText(result));
      }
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
        throw new Error(
          getSignInErrorText(exchange.translation_key, exchange.error) ||
            "Invalid response from server",
        );
      }
      const { user } = await api.authenticateWithToken(exchange.access_token);
      options.onAuthenticated({ token: exchange.access_token, user });
      restorePage();
    } catch (error) {
      // first, as the address says which login page to show
      restorePage();
      await options.onRefused(error);
    }

    function restorePage() {
      // the callback page of the remote app already returned to that path
      if (!remoteId) restoreReturnPath(returnPath);
    }
  };

  return {
    authProviders,
    hasHomeAssistantAuth,
    signInMethods,
    passwordEnabled,
    autoLaunchProviderId,
    startedProviderId,
    fetchAuthProviders,
    startExternalLogin,
    cancelExternalLogin,
    setLinkAside,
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

  // where the app completes the sign-in itself (completeExternalLogin), if it can
  function getRedirectTarget(providerId: string): "server" | "app" | undefined {
    if (isRemoteConnection.value) {
      return canReturnToRemoteApp(findProvider(providerId)) ? "app" : undefined;
    }
    return canReturnToThisPage() ? "server" : undefined;
  }

  function restoreReturnPath(returnPath: string): void {
    const url = new URL(window.location.origin + returnPath);
    window.history.replaceState(window.history.state, "", url.href);
    // not awaited: a route that needs a scope waits until the app is signed in
    void router.replace(url.hash.slice(1) || "/");
  }
}
