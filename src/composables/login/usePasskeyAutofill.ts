import { type PickedPasskey, pickAutofilledPasskey } from "@/helpers/passkeys";
import { tryOnScopeDispose, useIntervalFn } from "@vueuse/core";
import { type Ref, watch } from "vue";

// How long the server takes the answer to a request. The browser keeps a request
// at the username field open for as long as the page is.
const REQUEST_LIFETIME_MS = 300_000;
const EXPIRY_CHECK_INTERVAL_MS = 1000;

export interface PasskeyAutofillOptions {
  // whether the username field is ready to sign in with a passkey
  isOffered: Readonly<Ref<boolean>>;
  onPicked: (passkey: PickedPasskey) => void;
}

/**
 * Offer the user's passkeys at the username field of the login page.
 *
 * :param options: When to offer them, and what to do with the one the user picks.
 */
export function usePasskeyAutofill({
  isOffered,
  onPicked,
}: PasskeyAutofillOptions) {
  let request: AbortController | undefined;
  let expiresAt = 0;

  // Compares the clock, as a timer stands still while the device sleeps. Only a
  // request that expired is replaced, so a page has one open on the server.
  const { pause, resume } = useIntervalFn(
    () => {
      if (Date.now() >= expiresAt) void requestPasskey();
    },
    EXPIRY_CHECK_INTERVAL_MS,
    { immediate: false },
  );

  watch(
    isOffered,
    (offered) => {
      if (offered) {
        void requestPasskey();
        resume();
      } else {
        stop();
      }
    },
    // the browser takes one request at a time, so this one has to be gone before
    // another sign-in starts
    { immediate: true, flush: "sync" },
  );
  tryOnScopeDispose(stop);

  function stop() {
    pause();
    request?.abort();
  }

  async function requestPasskey() {
    request?.abort();
    request = new AbortController();
    expiresAt = Date.now() + REQUEST_LIFETIME_MS;
    try {
      const passkey = await pickAutofilledPasskey(request.signal);
      if (passkey) onPicked(passkey);
    } catch (error) {
      // the user did not ask for this, and the other ways to sign in still work
      console.warn("[Login] Can't offer passkeys at the username:", error);
    }
  }
}
