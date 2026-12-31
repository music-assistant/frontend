/**
 * Whether a host page frames the app, such as the Home Assistant panel.
 *
 * A host keeps navigation to itself, so gestures the browser normally runs
 * over the whole window do not reach us there and are ours to bring.
 */
export function isEmbedded(): boolean {
  return window.self !== window.top;
}

/**
 * The window name the Home Assistant frontend gives its own main window.
 *
 * Its pages read their URL from the window with this name: their own, else
 * their parent's, else the top one.
 */
export const HA_MAIN_WINDOW_NAME = "ha-main-window";

/**
 * Get this frame ready to show Home Assistant's sign-in page.
 *
 * In a Home Assistant Webpage dashboard our parent is Home Assistant's main
 * window, so its sign-in page would read the dashboard URL instead of its own,
 * find no redirect_uri there and fail with "Invalid redirect URI". Naming this
 * frame as the main window makes it read its own URL. The name stays across
 * the navigations of the sign-in, and `releaseHomeAssistantMainWindow` drops
 * it once the app loads again.
 */
export function claimHomeAssistantMainWindow(): void {
  if (isEmbedded()) {
    window.name = HA_MAIN_WINDOW_NAME;
  }
}

/**
 * Drop the window name a Home Assistant sign-in left on this window, so the
 * name points at Home Assistant's own main window only.
 */
export function releaseHomeAssistantMainWindow(): void {
  if (window.name === HA_MAIN_WINDOW_NAME) {
    window.name = "";
  }
}
