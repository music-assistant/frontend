import {
  canReturnToRemoteApp,
  canReturnToThisPage,
  HOME_ASSISTANT_PROVIDER_ID,
  openIdentityProvider,
} from "@/composables/useExternalSignIn";
import {
  type ExternalLoginResult,
  listenForExternalLogin,
  takeReturnedLink,
} from "@/helpers/external_login";
import { getSignInErrorText } from "@/helpers/sign_in_errors";
import { api, ApiCommandError } from "@/plugins/api";
import type { AuthProvider } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

/**
 * Linking an account at an identity provider to the signed-in user.
 *
 * The browser leaves the app for the identity provider. The link that comes
 * back is completed as soon as the page that uses this is on screen again.
 *
 * :param onLinked: Called when an account was linked.
 */
export function useLinkSignIn(onLinked: () => void) {
  const { t } = useI18n();

  const redirectMethods = ref<AuthProvider[]>([]);
  // the methods an account can be linked with over this connection
  const linkMethods = computed(() => redirectMethods.value.filter(canLink));
  // the server has methods to link with, but none of them works over this connection
  const needsOtherAddress = computed(
    () => redirectMethods.value.length > 0 && !linkMethods.value.length,
  );
  // the provider_id of the method being linked with, from its start on
  const startedProviderId = ref<string | null>(null);

  /**
   * Send the browser to the identity provider of a method to link an account.
   *
   * :param providerId: The provider_id of the method.
   */
  const startLink = async (providerId: string) => {
    startedProviderId.value = providerId;
    try {
      await openIdentityProvider(providerId, {
        redirectTarget: api.isRemoteConnection.value ? "app" : "server",
        purpose: "link",
      });
    } catch (error) {
      startedProviderId.value = null;
      showFailure(error);
    }
  };

  const stopListening = listenForExternalLogin((result) => {
    if (result.pending.purpose === "link") void completeLink(result);
  });

  onMounted(() => {
    void fetchMethods();
    const returned = takeReturnedLink();
    if (returned) void completeLink(returned);
  });
  onUnmounted(stopListening);

  return { linkMethods, needsOtherAddress, startedProviderId, startLink };

  async function fetchMethods(): Promise<void> {
    try {
      redirectMethods.value = (await api.getAuthProviders()).filter(
        (provider) => provider.requires_redirect,
      );
    } catch (error) {
      // the api already told the user
      console.error("Failed to load the sign-in methods:", error);
    }
  }

  // A link is only completed with a one-time code, so the sign-in has to be able
  // to return with one. Over Remote Access only Home Assistant can; Ingress
  // offers no sign-in that redirects.
  function canLink(provider: AuthProvider): boolean {
    if (store.isIngressSession) return false;
    return api.isRemoteConnection.value
      ? provider.provider_id === HOME_ASSISTANT_PROVIDER_ID &&
          canReturnToRemoteApp(provider)
      : canReturnToThisPage();
  }

  async function completeLink(result: ExternalLoginResult): Promise<void> {
    startedProviderId.value = null;
    try {
      if ("error" in result) {
        throw new Error(
          getSignInErrorText(result.error, result.errorDescription),
        );
      }
      const exchange = await api.exchangeAuthCode(
        result.state,
        result.code,
        result.pending.verifier,
      );
      if (!exchange.success) {
        throw new Error(
          getSignInErrorText(exchange.translation_key, exchange.error),
        );
      }
      toast.success(t("auth.linked_sign_ins.linked"));
      onLinked();
    } catch (error) {
      showFailure(error);
    }
  }

  function showFailure(error: unknown): void {
    // the api already shows the reason of a command that failed
    if (error instanceof ApiCommandError) return;
    toast.error(
      (error instanceof Error && error.message) ||
        t("auth.linked_sign_ins.link_failed"),
    );
  }
}
