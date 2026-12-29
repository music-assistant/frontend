import { DEVICE_CODE_GROUPS } from "@/helpers/device_sign_in";
import { splitCode } from "@/helpers/segmented_code";
import { api, ApiCommandError } from "@/plugins/api";
import type { DeviceSignInRequest } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, ref } from "vue";
import { toast } from "vue-sonner";

// the server's error code of a code that is wrong, expired or already used
const INVALID_DATA_ERROR_CODE = 3;

// module level, so the app and the profile open the dialog of the layout
const open = ref(false);
const codeParts = ref<string[]>([]);
// the sign-in the user decides on; null while the code is asked for
const request = ref<DeviceSignInRequest | null>(null);
const error = ref<string | null>(null);
const busy = ref(false);

const codeComplete = computed(() =>
  DEVICE_CODE_GROUPS.every(
    (length, index) => codeParts.value[index]?.length === length,
  ),
);

/**
 * Open the dialog in which the signed-in user signs in a device.
 *
 * :param code: The code the device shows, when it is known. It is looked up
 *     first, so the dialog opens where the user decides; without it the dialog
 *     asks for the code.
 */
export async function openDeviceSignIn(code = ""): Promise<void> {
  request.value = null;
  error.value = null;
  codeParts.value = splitCode(code, DEVICE_CODE_GROUPS);
  if (code) await lookUp();
  open.value = true;
}

/**
 * The state of the dialog that signs in a device, and its actions.
 *
 * `lookUp` goes from the code to the decision, `allow` and `deny` decide and
 * close the dialog. An action that fails leaves its reason in `error`.
 */
export function useDeviceSignIn() {
  return {
    open,
    codeParts,
    codeComplete,
    request,
    error,
    busy,
    lookUp,
    allow,
    deny,
  };
}

async function lookUp(): Promise<void> {
  if (!codeComplete.value) return;
  await run(async () => {
    request.value = await api.getDeviceSignIn(codeParts.value.join(""));
  });
}

function allow(): Promise<void> {
  return decide(
    (code) => api.approveDeviceSignIn(code),
    "auth.device_sign_in.allowed",
  );
}

function deny(): Promise<void> {
  return decide(
    (code) => api.denyDeviceSignIn(code),
    "auth.device_sign_in.denied",
  );
}

async function decide(
  send: (code: string) => Promise<void>,
  outcome: string,
): Promise<void> {
  if (!request.value) return;
  const { user_code: code, device_name: device } = request.value;
  await run(async () => {
    await send(code);
    toast.success($t(outcome, { device }));
    open.value = false;
  });
}

async function run(action: () => Promise<void>): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    await action();
  } catch (reason) {
    const details = reason instanceof ApiCommandError && reason.details;
    error.value = details || $t("auth.device_sign_in.failed");
    if (
      request.value &&
      reason instanceof ApiCommandError &&
      reason.error_code === INVALID_DATA_ERROR_CODE
    ) {
      // it can't be decided on any more, so the device needs a new code
      request.value = null;
      codeParts.value = [];
    }
  } finally {
    busy.value = false;
  }
}
