import {
  canReturnToRemoteApp,
  type useExternalSignIn,
} from "@/composables/useExternalSignIn";
import { isEmbedded } from "@/helpers/embedded";
import { hasHomeAssistantIngressPath } from "@/helpers/ingress";
import { isKnownServer } from "@/helpers/known_servers";
import {
  isAutoLaunchAllowed,
  isFullLoginRequested,
  preventAutoLaunch,
} from "@/helpers/login_page";
import { isPasskeyUseRemembered } from "@/helpers/passkey_use";
import { hasGuestConnectionContext } from "@/helpers/remembered_connection";
import { PASSKEY_LOGIN_METHOD } from "@/helpers/sign_in_methods";
import { api } from "@/plugins/api";
import type { SignInMethod } from "@/plugins/api/interfaces";
import { remoteConnectionManager } from "@/plugins/remote";
import { useTimeoutFn } from "@vueuse/core";
import { computed, type Ref, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { ConnectState } from "./useConnectState";

// Long enough to read where the page is going and to press the way out; the
// first moments of it go to the page fading in.
const AUTO_LAUNCH_DELAY_MS = 1500;

export interface SignInStepOptions {
  state: ConnectState;
  externalSignIn: Pick<
    ReturnType<typeof useExternalSignIn>,
    | "signInMethods"
    | "passwordEnabled"
    | "autoLaunchProviderId"
    | "fetchAuthProviders"
    | "cancelExternalLogin"
  >;
  // set while a sign-in runs
  isAuthenticating: Readonly<Ref<boolean>>;
  // whether one of the buttons asks for a passkey on this page
  canAskForPasskey: Readonly<Ref<boolean>>;
  // starts the sign-in with a method, as its button does
  signInWith: (providerId: string) => Promise<void>;
}

/**
 * The sign-in step of the login page, as the sign-in policy of the server wants it.
 *
 * :param options: The state of the login page and its sign-in methods.
 */
export function useSignInStep(options: SignInStepOptions) {
  const { isAuthenticating } = options;
  const { step, connectionStatusMessage, isRemoteConnection } = options.state;
  const {
    signInMethods,
    passwordEnabled,
    autoLaunchProviderId,
    fetchAuthProviders,
    cancelExternalLogin,
  } = options.externalSignIn;
  const { t } = useI18n();

  const fullLogin = ref(false);
  // set while the methods load and it is not decided yet what opens by itself
  const isDeciding = ref(false);
  // without any method to show, the form keeps the page from being empty
  const showPasswordForm = computed(
    () =>
      passwordEnabled.value || fullLogin.value || !signInMethods.value.length,
  );

  // the server of the last new-server step the user went on from
  let confirmedRemoteId: string | null | undefined;

  const { start: startCountdown } = useTimeoutFn(
    async (providerId: string) => {
      // the user can take the way out in the meantime, or the connection drop
      if (step.value !== "auto-launch") return;
      await options.signInWith(providerId);
      // stays set while the browser leaves for the identity provider
      if (!isAuthenticating.value && step.value === "auto-launch") showLogin();
    },
    AUTO_LAUNCH_DELAY_MS,
    { immediate: false },
  );

  /**
   * Show the sign-in step with every way to sign in that is on offer. A server
   * that is new on this device gets the new-server step first.
   */
  const showLogin = () => {
    if (
      isNewServer() &&
      confirmedRemoteId !== remoteConnectionManager.currentRemoteId.value
    ) {
      step.value = "new-server";
      return;
    }
    fullLogin.value = isFullLoginRequested();
    step.value = "login";
  };

  /**
   * Load the sign-in methods of the connected server and show the sign-in step,
   * or open the method that the server wants to open by itself. Without one, the
   * step opens with the prompt for a passkey in a browser that used one before.
   */
  const showSignIn = async () => {
    isDeciding.value = true;
    try {
      await fetchAuthProviders();
      const method = getMethodToOpen();
      if (!method) {
        // before the username field asks for a passkey too, as a browser can
        // allow only one request without a tap
        if (shouldAskForPasskey()) {
          void options.signInWith(PASSKEY_LOGIN_METHOD);
        }
        showLogin();
        return;
      }
      preventAutoLaunch();
      connectionStatusMessage.value = t(
        "login.taking_you_to",
        { name: method.name },
        "Taking you to {name}…",
      );
      step.value = "auto-launch";
      startCountdown(method.provider_id);
    } finally {
      isDeciding.value = false;
    }
  };

  /** Go on from the new-server step to the sign-in step. */
  const continueToLogin = () => {
    confirmedRemoteId = remoteConnectionManager.currentRemoteId.value;
    showLogin();
  };

  /** Stop the sign-in that opens by itself and show the other ways. */
  const stopAutoLaunch = () => {
    cancelExternalLogin();
    showLogin();
  };

  return {
    showPasswordForm,
    isDeciding,
    showLogin,
    showSignIn,
    continueToLogin,
    stopAutoLaunch,
  };

  /** Whether nobody signed in to the connected remote server here before. */
  function isNewServer(): boolean {
    return (
      (isRemoteConnection.value || api.isRemoteConnection.value) &&
      !isKnownServer(remoteConnectionManager.currentRemoteId.value)
    );
  }

  /** Whether a way to sign in may open by itself on this page. */
  function canOpenByItself(): boolean {
    return (
      isAutoLaunchAllowed() &&
      !isFullLoginRequested() &&
      !hasHomeAssistantIngressPath() &&
      // an identity provider can refuse to show its page in a frame
      !isEmbedded() &&
      !hasGuestConnectionContext() &&
      !isNewServer()
    );
  }

  function shouldAskForPasskey(): boolean {
    return (
      canOpenByItself() &&
      options.canAskForPasskey.value &&
      isPasskeyUseRemembered(api.serverInfo.value?.server_id)
    );
  }

  function getMethodToOpen(): SignInMethod | undefined {
    if (!canOpenByItself()) return undefined;
    return signInMethods.value.find(
      (method) =>
        method.provider_id === autoLaunchProviderId.value &&
        (!isRemoteConnection.value || canReturnToRemoteApp(method)),
    );
  }
}
