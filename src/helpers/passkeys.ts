import { isEmbedded } from "@/helpers/embedded";
import { isWebUrl } from "@/helpers/utils";
import { api } from "@/plugins/api";
import type {
  PasskeyInfo,
  PasskeyRegistrationResponse,
  PasskeyResponse,
  PasskeySignInResponse,
  PasskeySignInResult,
} from "@/plugins/api/interfaces";
import { isCompanionApp } from "@/plugins/companion";
import { remoteConnectionManager } from "@/plugins/remote";
import { sha256 } from "@noble/hashes/sha2.js";

/** The most characters the server takes in the name of a passkey. */
export const PASSKEY_NAME_MAX_LENGTH = 64;

/** Why passkeys don't work on this page. */
export type PasskeyObstacle =
  "no_secure_address" | "other_address" | "unsupported_browser";

/** A passkey the user picked, ready to sign in with. */
export interface PickedPasskey {
  challengeId: string;
  answer: PasskeySignInResponse;
}

/**
 * Get what keeps this page from creating and using passkeys, null for nothing.
 *
 * :param rpId: The host name passkeys work on over this connection, null for none.
 */
export function getPasskeyObstacle(
  rpId: string | null,
): PasskeyObstacle | null {
  if (!rpId) return "no_secure_address";
  // checked before the browser: it hides PublicKeyCredential from an insecure page
  if (
    !window.isSecureContext ||
    // the server only takes a passkey from the exact address, port included
    window.location.origin !== new URL(getPasskeyAddress(rpId)).origin ||
    isEmbedded() ||
    // the webview of an app can't create a passkey for the address of the server
    isCompanionApp()
  ) {
    return "other_address";
  }
  return browserHasPasskeys() ? null : "unsupported_browser";
}

/**
 * Whether this page can create and use passkeys.
 *
 * :param rpId: The host name passkeys work on over this connection, null for none.
 */
export function canUsePasskeys(rpId: string | null): boolean {
  return getPasskeyObstacle(rpId) === null;
}

/**
 * Get the address to open in a browser to create and use passkeys.
 *
 * :param rpId: The host name passkeys work on over this connection.
 */
export function getPasskeyAddress(rpId: string): string {
  // the External URL of the server also has its port and path
  const externalUrl = api.serverInfo.value?.external_url;
  if (isWebUrl(externalUrl)) {
    const { protocol, hostname } = new URL(externalUrl);
    if (protocol === "https:" && hostname === rpId) return externalUrl;
  }
  return `https://${rpId}`;
}

/**
 * Whether this page can sign in to the connected server with a passkey.
 *
 * :param rpId: The host name passkeys work on over this connection, null for none.
 */
export function canSignInWithPasskey(rpId: string | null): boolean {
  return (
    canUsePasskeys(rpId) &&
    (api.isRemoteConnection.value || isServerOfThisPage())
  );
}

/**
 * Let the user create a passkey and add it to their account.
 *
 * Returns the added passkey, or null when the user closed the browser's prompt.
 *
 * :param name: The name to show for it, cut off when it is too long.
 */
export async function registerPasskey(
  name: string,
): Promise<PasskeyInfo | null> {
  const registration = await api.startPasskeyRegistration();
  const publicKey = toCreationOptions(registration.options);
  const credential = await promptForPasskey(() =>
    navigator.credentials.create({ publicKey }),
  );
  if (!credential) return null;
  return await api.finishPasskeyRegistration(
    registration.challenge_id,
    toRegistrationResponse(credential),
    name.slice(0, PASSKEY_NAME_MAX_LENGTH),
  );
}

/**
 * Sign in to the connected server with a passkey.
 *
 * Returns what the server answers, or null when the user closed the browser's
 * prompt.
 *
 * :param picked: The passkey to sign in with, by default the one the user picks
 *     in the browser's prompt.
 */
export async function signInWithPasskey(
  picked?: PickedPasskey,
): Promise<PasskeySignInResult | null> {
  const passkey = picked ?? (await pickPasskey());
  if (!passkey) return null;
  return await api.finishPasskeySignIn(passkey.challengeId, passkey.answer);
}

/**
 * Have the browser list the user's passkeys at the username field, without a
 * prompt, and wait until the user picks one.
 *
 * Returns the picked passkey, or null when there is none: the browser can't do
 * this, the user closed its prompt, or the signal aborted the request.
 *
 * :param signal: Takes the passkeys off the username field again, which any
 *     other request for a passkey needs first.
 */
export async function pickAutofilledPasskey(
  signal: AbortSignal,
): Promise<PickedPasskey | null> {
  // older browsers have passkeys without this
  if (!(await PublicKeyCredential.isConditionalMediationAvailable?.())) {
    return null;
  }
  if (signal.aborted) return null;
  try {
    const picked = await pickPasskey({ mediation: "conditional", signal });
    return signal.aborted ? null : picked;
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  }
}

async function pickPasskey(
  request: Pick<CredentialRequestOptions, "mediation" | "signal"> = {},
): Promise<PickedPasskey | null> {
  const { challenge_id, options } = await api.startPasskeySignIn();
  const publicKey = {
    ...options,
    challenge: getChallengeToSign(fromBase64Url(options.challenge)),
  } as PublicKeyCredentialRequestOptions;
  const credential = await promptForPasskey(() =>
    navigator.credentials.get({ ...request, publicKey }),
  );
  if (!credential) return null;
  return { challengeId: challenge_id, answer: toSignInResponse(credential) };
}

async function promptForPasskey(
  prompt: () => Promise<Credential | null>,
): Promise<PublicKeyCredential | null> {
  try {
    return (await prompt()) as PublicKeyCredential | null;
  } catch (error) {
    // also what the browser reports when the prompt timed out
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      return null;
    }
    throw error;
  }
}

// A passkey answers for the address of this page, so only the server on that
// address gets to ask for it.
function isServerOfThisPage(): boolean {
  return (
    !!api.baseUrl && new URL(api.baseUrl).origin === window.location.origin
  );
}

// All servers share the address of the remote app, so there the challenge carries
// the Remote ID of the server it is for.
function getChallengeToSign(challenge: ArrayBuffer): ArrayBuffer {
  if (!api.isRemoteConnection.value) return challenge;
  const remoteId = remoteConnectionManager.currentRemoteId.value;
  if (!remoteId) throw new Error("The Remote ID of the server is not known");
  return Uint8Array.from(
    sha256(
      Uint8Array.of(
        ...new Uint8Array(challenge),
        ...new TextEncoder().encode(remoteId),
      ),
    ),
  ).buffer;
}

function browserHasPasskeys(): boolean {
  return !!window.PublicKeyCredential && !!navigator.credentials;
}

// Converted here and not with parseCreationOptionsFromJSON, which older iPhones
// lack, and toJSON, which fails on the credential of a password manager that
// takes the place of the browser.
function toCreationOptions(
  options: PublicKeyCredentialCreationOptionsJSON,
): PublicKeyCredentialCreationOptions {
  return {
    ...options,
    challenge: fromBase64Url(options.challenge),
    user: { ...options.user, id: fromBase64Url(options.user.id) },
    excludeCredentials: options.excludeCredentials?.map((excluded) => ({
      ...excluded,
      id: fromBase64Url(excluded.id),
    })),
  } as PublicKeyCredentialCreationOptions;
}

function toRegistrationResponse(
  credential: PublicKeyCredential,
): PasskeyRegistrationResponse {
  const response = credential.response as AuthenticatorAttestationResponse;
  return {
    ...toPasskeyResponse(credential),
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      attestationObject: toBase64Url(response.attestationObject),
      ...(typeof response.getTransports === "function" && {
        transports: response.getTransports(),
      }),
    },
  };
}

function toSignInResponse(
  credential: PublicKeyCredential,
): PasskeySignInResponse {
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    ...toPasskeyResponse(credential),
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      authenticatorData: toBase64Url(response.authenticatorData),
      signature: toBase64Url(response.signature),
      ...(response.userHandle && {
        userHandle: toBase64Url(response.userHandle),
      }),
    },
  };
}

function toPasskeyResponse(credential: PublicKeyCredential): PasskeyResponse {
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    ...(credential.authenticatorAttachment && {
      authenticatorAttachment: credential.authenticatorAttachment,
    }),
    clientExtensionResults: credential.getClientExtensionResults(),
  };
}

function fromBase64Url(value: string): ArrayBuffer {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0)).buffer;
}

function toBase64Url(buffer: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
