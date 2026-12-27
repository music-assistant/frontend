import {
  canReturnToRemoteApp,
  type useExternalSignIn,
} from "@/composables/useExternalSignIn";
import { isEmbedded } from "@/helpers/embedded";
import { hasHomeAssistantIngressPath } from "@/helpers/ingress";
import {
  isAutoLaunchAllowed,
  isFullLoginRequested,
  preventAutoLaunch,
} from "@/helpers/login_page";
import { hasGuestConnectionContext } from "@/helpers/remembered_connection";
import type { SignInMethod } from "@/plugins/api/interfaces";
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
  // without any method to show, the form keeps the page from being empty
  const showPasswordForm = computed(
    () =>
      passwordEnabled.value || fullLogin.value || !signInMethods.value.length,
  );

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

  /** Show the sign-in step with every way to sign in that is on offer. */
  const showLogin = () => {
    fullLogin.value = isFullLoginRequested();
    step.value = "login";
  };

  /**
   * Load the sign-in methods of the connected server and show the sign-in step,
   * or open the method that the server wants to open by itself.
   */
  const showSignIn = async () => {
    await fetchAuthProviders();
    const method = getMethodToOpen();
    if (!method) {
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
  };

  /** Stop the sign-in that opens by itself and show the other ways. */
  const stopAutoLaunch = () => {
    cancelExternalLogin();
    showLogin();
  };

  return { showPasswordForm, showLogin, showSignIn, stopAutoLaunch };

  function getMethodToOpen(): SignInMethod | undefined {
    if (
      !isAutoLaunchAllowed() ||
      isFullLoginRequested() ||
      hasHomeAssistantIngressPath() ||
      // an identity provider can refuse to show its page in a frame
      isEmbedded() ||
      hasGuestConnectionContext()
    ) {
      return undefined;
    }
    return signInMethods.value.find(
      (method) =>
        method.provider_id === autoLaunchProviderId.value &&
        (!isRemoteConnection.value || canReturnToRemoteApp(method)),
    );
  }
}
