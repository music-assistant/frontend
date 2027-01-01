import { rememberPasskeyUse } from "@/helpers/passkey_use";
import { registerPasskey } from "@/helpers/passkeys";
import { api, ApiCommandError } from "@/plugins/api";
import { getDeviceName } from "@/plugins/api/helpers";
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

/**
 * Adding a passkey of this device to the signed-in user.
 *
 * `addPasskey` opens the browser's prompt, tells the user how it went and
 * resolves to whether a passkey was added; a prompt that the user closes adds
 * none and tells nothing. `adding` is true while it runs.
 */
export function useAddPasskey() {
  const { t } = useI18n();
  const adding = ref(false);

  const addPasskey = async (): Promise<boolean> => {
    adding.value = true;
    try {
      if (!(await registerPasskey(getDeviceName()))) return false;
      rememberPasskeyUse(api.serverInfo.value?.server_id);
      toast.success(t("auth.passkeys.added"));
      return true;
    } catch (error) {
      toast.error(failureText(error));
      return false;
    } finally {
      adding.value = false;
    }
  };

  return { adding, addPasskey };

  function failureText(error: unknown): string {
    if (error instanceof ApiCommandError && error.details) return error.details;
    // the browser found one of the user's passkeys on the device
    if (error instanceof DOMException && error.name === "InvalidStateError") {
      return t("auth.passkeys.already_added");
    }
    return t("auth.passkeys.add_failed");
  }
}
