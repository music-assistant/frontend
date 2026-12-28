import {
  declinePasskeyOffer,
  isPasskeyOfferDeclined,
} from "@/helpers/passkey_offer";
import { canUsePasskeys } from "@/helpers/passkeys";
import { canOpenUnaskedDialog } from "@/helpers/shown_elements";
import { canLinkSignIns } from "@/helpers/users";
import { api } from "@/plugins/api";
import { store } from "@/plugins/store";
import { ref } from "vue";

// module level, so the app opens the dialog of the layout
const open = ref(false);

/**
 * Open the dialog that offers the signed-in user to add a passkey, if one can
 * be added on this page, the user has none for this address yet, did not turn
 * the offer down on this device before, and nothing else keeps the screen.
 */
export async function offerPasskey(): Promise<void> {
  const user = store.currentUser;
  const serverId = api.serverInfo.value?.server_id;
  if (
    !user ||
    !serverId ||
    !canLinkSignIns(user) ||
    isPasskeyOfferDeclined(serverId, user.user_id)
  ) {
    return;
  }
  try {
    const { passkey_rp_id: rpId } = await api.getSignInOptions();
    if (!canUsePasskeys(rpId)) return;
    const passkeys = await api.getPasskeys();
    if (passkeys.some((passkey) => passkey.rp_id === rpId)) return;
    if (canOpenUnaskedDialog()) open.value = true;
  } catch (error) {
    // the api already told the user
    console.error("Failed to check whether to offer a passkey:", error);
  }
}

/**
 * Whether the offer to add a passkey is open.
 *
 * `decline` closes it and keeps it from opening on this device again for the
 * signed-in user.
 */
export function usePasskeyOffer() {
  return { open, decline };
}

function decline(): void {
  open.value = false;
  const userId = store.currentUser?.user_id;
  const serverId = api.serverInfo.value?.server_id;
  if (userId && serverId) declinePasskeyOffer(serverId, userId);
}
