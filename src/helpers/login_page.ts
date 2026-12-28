const AUTO_LAUNCH_STORAGE_KEY = "ma_auto_launch_done";
// what an address holds after a sign-in elsewhere returned to it
const SIGN_IN_RETURN_PARAMS = ["code", "state", "error"];

/** The query parameter that asks for the complete login page. */
export const FULL_LOGIN_PARAM = "local";

/**
 * Return whether the address asks for the complete login page: with the
 * password form, and without a sign-in method that opens by itself.
 */
export function isFullLoginRequested(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get(FULL_LOGIN_PARAM) === "1";
}

/** Return whether a sign-in elsewhere returned to this address. */
export function hasSignInReturned(): boolean {
  const params = new URLSearchParams(window.location.search);
  return SIGN_IN_RETURN_PARAMS.some((name) => params.has(name));
}

/** Return whether a sign-in method may still open by itself in this tab. */
export function isAutoLaunchAllowed(): boolean {
  return sessionStorage.getItem(AUTO_LAUNCH_STORAGE_KEY) === null;
}

/** Keep the sign-in methods from opening by themselves in this tab. */
export function preventAutoLaunch(): void {
  sessionStorage.setItem(AUTO_LAUNCH_STORAGE_KEY, "true");
}
