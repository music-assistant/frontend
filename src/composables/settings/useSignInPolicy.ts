import { PASSKEY_LOGIN_METHOD } from "@/helpers/sign_in_methods";
import { api, ApiCommandError } from "@/plugins/api";
import {
  type AuthPolicy,
  EventType,
  type SignInMethod,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { toast } from "vue-sonner";

/** The settings of the policy that can be changed. */
export type AuthPolicyChanges = Partial<
  Pick<AuthPolicy, "password_login_enabled" | "auto_launch_provider_id">
>;

const INSUFFICIENT_PERMISSIONS_ERROR_CODE = 22;

/**
 * The sign-in policy of the server, kept up to date while the component that
 * uses this is on screen.
 */
export function useSignInPolicy() {
  // null until it is loaded, and when this user or server can not read it
  const policy = ref<AuthPolicy | null>(null);
  const loading = ref(true);
  const saving = ref(false);
  const methods = ref<SignInMethod[]>([]);
  // the methods the login page can open by itself
  const browserMethods = computed(() =>
    methods.value.filter(
      (method) =>
        method.requires_redirect &&
        method.available &&
        method.provider_id !== PASSKEY_LOGIN_METHOD,
    ),
  );
  let latestLoad = 0;

  /**
   * Save a change of the policy and tell the user how that went.
   *
   * :param changes: The settings to change, the others stay as they are.
   */
  const savePolicy = async (changes: AuthPolicyChanges) => {
    if (!policy.value || saving.value) return;
    const { password_login_enabled, auto_launch_provider_id } = {
      ...policy.value,
      ...changes,
    };
    saving.value = true;
    try {
      policy.value = await api.updateAuthPolicy(
        password_login_enabled,
        auto_launch_provider_id,
      );
      toast.success($t("settings.settings_saved"));
    } catch (error) {
      toast.error(
        (error instanceof ApiCommandError && error.details) ||
          $t("settings.save_failed"),
      );
      // a refusal means that something changed since the policy was loaded
      await loadPolicy({ quiet: true });
    } finally {
      saving.value = false;
    }
  };

  let unsubscribe: (() => void) | undefined;
  onMounted(() => {
    unsubscribe = api.subscribe(
      EventType.AUTH_SIGNIN_METHODS_UPDATED,
      () => void loadPolicy(),
    );
    void loadPolicy();
  });
  onUnmounted(() => unsubscribe?.());

  return { policy, loading, saving, browserMethods, savePolicy };

  async function loadPolicy({ quiet = false } = {}): Promise<void> {
    const load = ++latestLoad;
    try {
      const [loadedPolicy, options] = await Promise.all([
        api.getAuthPolicy({ suppressGlobalError: true }),
        api.getSignInOptions({ suppressGlobalError: true }),
      ]);
      // a later load knows better
      if (load !== latestLoad) return;
      policy.value = loadedPolicy;
      methods.value = options.methods;
    } catch (error) {
      console.warn("Failed to load the sign-in policy:", error);
      // not everyone who gets here can read the policy, which is no news
      const isAllowed = !(
        error instanceof ApiCommandError &&
        error.error_code === INSUFFICIENT_PERMISSIONS_ERROR_CODE
      );
      if (isAllowed && !quiet && load === latestLoad) {
        toast.error($t("settings.settings_load_failed"));
      }
    } finally {
      if (load === latestLoad) loading.value = false;
    }
  }
}
