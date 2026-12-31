import { forgetPasskeyUse, rememberPasskeyUse } from "@/helpers/passkey_use";
import { type PickedPasskey, signInWithPasskey } from "@/helpers/passkeys";
import { getSignInErrorText } from "@/helpers/sign_in_errors";
import { PASSKEY_LOGIN_METHOD } from "@/helpers/sign_in_methods";
import { api } from "@/plugins/api";
import type { User } from "@/plugins/api/interfaces";
import type { Ref } from "vue";
import { useI18n } from "vue-i18n";

export interface PasskeySignInOptions {
  // set while the sign-in runs; stays set once it succeeded
  isAuthenticating: Ref<boolean>;
  // the provider_id of the method being signed in with
  startedProviderId: Ref<string | null>;
  // why the sign-in failed
  loginError: Ref<string | null>;
  onAuthenticated: (credentials: { token: string; user: User }) => void;
}

/**
 * Signing in on the login page itself with a passkey.
 *
 * :param options: The state and callbacks of the login page.
 */
export function usePasskeySignIn(options: PasskeySignInOptions) {
  const { isAuthenticating, startedProviderId, loginError } = options;
  const { t } = useI18n();

  /**
   * Sign in with a passkey.
   *
   * A sign-in that fails leaves its reason in loginError; a prompt that the user
   * closes leaves nothing.
   *
   * :param picked: The passkey to sign in with, by default the one the user
   *     picks in the browser's prompt.
   */
  const startPasskeySignIn = async (picked?: PickedPasskey) => {
    isAuthenticating.value = true;
    startedProviderId.value = PASSKEY_LOGIN_METHOD;
    loginError.value = null;
    try {
      const result = await signInWithPasskey(picked);
      if (!result) {
        isAuthenticating.value = false;
        return;
      }
      if (!result.success || !result.access_token) {
        forgetPasskeyUse(api.serverInfo.value?.server_id);
        throw new Error(
          getSignInErrorText(result.translation_key, result.error) ||
            "Invalid response from server",
        );
      }
      const { user } = await api.authenticateWithToken(result.access_token);
      rememberPasskeyUse(api.serverInfo.value?.server_id);
      options.onAuthenticated({ token: result.access_token, user });
    } catch (error) {
      console.error("[Login] Sign-in with a passkey failed:", error);
      loginError.value = getErrorMessage(error);
      isAuthenticating.value = false;
    } finally {
      startedProviderId.value = null;
    }
  };

  return { startPasskeySignIn };

  function getErrorMessage(error: unknown): string {
    // the text of an error of the browser is not written for users
    return error instanceof Error && !(error instanceof DOMException)
      ? error.message
      : t(
          "login.error_sign_in_start_failed",
          "Couldn't start the sign-in. Please try again.",
        );
  }
}
