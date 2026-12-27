/**
 * Pending sign-ins with an external identity provider that the app completes
 * itself. Over Remote Access they return through the app.music-assistant.io
 * callback page, on a direct connection the server returns them to the app, or
 * to the desktop app that opened them in the system browser.
 *
 * The key, the channel and the message shapes are shared with the callback page
 * (music-assistant/app.music-assistant.io, public/auth/callback/index.html).
 */

// the callback page hands a sign-in back only to an app on its own origin
const CALLBACK_ORIGIN = "https://app.music-assistant.io";
const STORAGE_KEY_PREFIX = "ma.external_login.";
const REMOTE_SIGN_IN_STORAGE_KEY = "ma.remote_sign_in";
const CHANNEL_NAME = "ma-external-login";
const PENDING_LIFETIME_MS = 10 * 60 * 1000;
const CALLBACK_PARAMS = ["code", "state", "error", "error_description"];

export interface PendingExternalLogin {
  verifier: string;
  // the server it was started on over Remote Access; absent on a direct connection
  remoteId?: string;
  // same-origin path (with query and hash) to come back to
  returnPath: string;
  createdAt: number;
  // links the account to the signed-in user; absent when it signs a user in
  purpose?: "link";
}

export interface ExternalLoginError {
  // the key of the reason: one of the server, or the OAuth error of the provider
  error: string;
  // the reason in the words of who refused it; absent when none was given
  errorDescription?: string;
}

export type ExternalLoginResult = {
  state: string;
  pending: PendingExternalLogin;
} & ({ code: string } | ExternalLoginError);

/** What an identity provider returned with, as the query of its return gives it. */
export interface ExternalLoginAnswer {
  state: string;
  code: string | null;
  error: string | null;
  error_description: string | null;
}

// a returned link, from the start of the app until its page is on screen
let returnedLink: ExternalLoginResult | null = null;

/**
 * Return whether a sign-in can return to this app through the callback page.
 */
export function canReturnExternalLogin(): boolean {
  return window.location.origin === CALLBACK_ORIGIN;
}

/**
 * Remember a started sign-in until the identity provider returns.
 *
 * It is kept in this tab and mirrored to localStorage, for a provider that
 * finishes in another tab.
 *
 * :param state: The state the server returned for the sign-in.
 * :param pending: The sign-in to remember.
 */
export function savePendingExternalLogin(
  state: string,
  pending: PendingExternalLogin,
): void {
  pruneExpired(localStorage);
  pruneExpired(sessionStorage);
  const value = JSON.stringify(pending);
  sessionStorage.setItem(STORAGE_KEY_PREFIX + state, value);
  localStorage.setItem(STORAGE_KEY_PREFIX + state, value);
}

/**
 * Return the current same-origin path to come back to after signing in.
 */
export function getExternalLoginReturnPath(): string {
  const url = new URL(window.location.href);
  for (const name of CALLBACK_PARAMS) url.searchParams.delete(name);
  return url.pathname + url.search + url.hash;
}

/**
 * Take the result of a sign-in that returned to this page, if any.
 *
 * Removes the callback parameters from the URL whenever a state is present;
 * a state without a pending sign-in of this browser is dropped.
 *
 * :return: The result with its pending sign-in, or null when the URL carries
 *     none (or one this browser did not start).
 */
export function takeExternalLoginReturn(): ExternalLoginResult | null {
  const params = new URLSearchParams(window.location.search);
  const state = params.get("state");
  if (state === null) return null;

  const url = new URL(window.location.href);
  for (const name of CALLBACK_PARAMS) url.searchParams.delete(name);
  window.history.replaceState(window.history.state, "", url.href);

  return takeExternalLogin({
    state,
    code: params.get("code"),
    error: params.get("error"),
    error_description: params.get("error_description"),
  });
}

/**
 * Take the pending sign-in that an answer belongs to; it is no longer pending.
 *
 * :param answer: What the identity provider returned with.
 * :return: The result with its pending sign-in, or null when the answer is
 *     empty or this browser did not start the sign-in.
 */
export function takeExternalLogin(
  answer: ExternalLoginAnswer,
): ExternalLoginResult | null {
  const { state, code, error, error_description } = answer;
  const ownPending = takePending(sessionStorage, state);
  const mirroredPending = takePending(localStorage, state);
  const pending = ownPending ?? mirroredPending;
  if (!pending) {
    console.warn(
      "[ExternalLogin] Ignoring a sign-in this browser didn't start",
    );
    return null;
  }
  return toResult(state, pending, code, error, error_description);
}

/**
 * Forget a started sign-in that will not return anymore.
 *
 * :param state: The state the server returned for the sign-in.
 */
export function dropPendingExternalLogin(state: string): void {
  sessionStorage.removeItem(STORAGE_KEY_PREFIX + state);
  localStorage.removeItem(STORAGE_KEY_PREFIX + state);
}

/**
 * Remember the server of a sign-in that leaves this tab over Remote Access and
 * returns with a login token instead of a state.
 *
 * :param remoteId: The remote ID the app is connected to.
 */
export function saveRemoteSignIn(remoteId: string): void {
  sessionStorage.setItem(
    REMOTE_SIGN_IN_STORAGE_KEY,
    JSON.stringify({ remoteId, createdAt: Date.now() }),
  );
}

/**
 * Take the remote ID of the sign-in that left this tab over Remote Access; it is
 * no longer remembered.
 *
 * :return: The remote ID, or null when none left recently.
 */
export function takeRemoteSignIn(): string | null {
  const value = sessionStorage.getItem(REMOTE_SIGN_IN_STORAGE_KEY);
  dropRemoteSignIn();
  if (!value) return null;
  const signIn: { remoteId: string; createdAt: number } = JSON.parse(value);
  return isExpired(signIn) ? null : signIn.remoteId;
}

/** Forget the server of a sign-in that left this tab over Remote Access. */
export function dropRemoteSignIn(): void {
  sessionStorage.removeItem(REMOTE_SIGN_IN_STORAGE_KEY);
}

/**
 * Listen for the callback page handing a sign-in this tab started to it.
 *
 * :param onResult: Called with the result; the sign-in is no longer pending.
 * :return: A function that stops listening.
 */
export function listenForExternalLogin(
  onResult: (result: ExternalLoginResult) => void,
): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent) => {
    const data = event.data;
    if (data?.type !== CHANNEL_NAME || typeof data.state !== "string") return;
    // only this tab's own sign-in: the localStorage mirror is shared by every tab
    const pending = takePending(sessionStorage, data.state);
    if (!pending) return;
    localStorage.removeItem(STORAGE_KEY_PREFIX + data.state);
    channel.postMessage({ type: "ack", state: data.state });
    const result = toResult(
      data.state,
      pending,
      typeof data.code === "string" ? data.code : null,
      typeof data.error === "string" ? data.error : null,
      typeof data.error_description === "string"
        ? data.error_description
        : null,
    );
    if (result) onResult(result);
  };
  return () => channel.close();
}

/**
 * Keep a returned link until the page that completes it takes it.
 *
 * :param result: The returned sign-in, which was started to link an account.
 */
export function keepReturnedLink(result: ExternalLoginResult): void {
  returnedLink = result;
}

/**
 * Take the link that returned to this app, if any.
 */
export function takeReturnedLink(): ExternalLoginResult | null {
  const result = returnedLink;
  returnedLink = null;
  return result;
}

function toResult(
  state: string,
  pending: PendingExternalLogin,
  code: string | null,
  error: string | null,
  errorDescription: string | null,
): ExternalLoginResult | null {
  if (code) return { state, pending, code };
  if (!error) return null;
  return {
    state,
    pending,
    error,
    errorDescription: errorDescription || undefined,
  };
}

function takePending(
  storage: Storage,
  state: string,
): PendingExternalLogin | null {
  const key = STORAGE_KEY_PREFIX + state;
  const pending = readPending(storage, key);
  storage.removeItem(key);
  return pending && !isExpired(pending) ? pending : null;
}

function readPending(
  storage: Storage,
  key: string,
): PendingExternalLogin | null {
  try {
    const pending = JSON.parse(storage.getItem(key) ?? "null");
    return typeof pending?.verifier === "string" &&
      ["string", "undefined"].includes(typeof pending.remoteId) &&
      typeof pending.returnPath === "string" &&
      typeof pending.createdAt === "number"
      ? pending
      : null;
  } catch {
    return null;
  }
}

function isExpired(pending: Pick<PendingExternalLogin, "createdAt">): boolean {
  return Date.now() - pending.createdAt > PENDING_LIFETIME_MS;
}

function pruneExpired(storage: Storage): void {
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index);
    if (!key?.startsWith(STORAGE_KEY_PREFIX)) continue;
    const pending = readPending(storage, key);
    if (!pending || isExpired(pending)) storage.removeItem(key);
  }
}
