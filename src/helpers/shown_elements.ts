import { store } from "@/plugins/store";

// not every dialog sets the store's dialogActive
const DIALOG = '[role="dialog"], [role="alertdialog"]';
const HIDDEN =
  '[hidden], [aria-hidden="true"], [data-state="closed"], [style*="display: none"]';

/** Whether the page shows an element that matches the selector, such as an open dialog. */
export function isShown(selector: string): boolean {
  return [...document.querySelectorAll(selector)].some(
    (element) => !element.closest(HIDDEN),
  );
}

/**
 * Whether a dialog that the user did not ask for may open now: another dialog,
 * the fullscreen player and a frameless (kiosk) view keep the screen.
 */
export function canOpenUnaskedDialog(): boolean {
  return (
    !store.dialogActive &&
    !isShown(DIALOG) &&
    !store.showFullscreenPlayer &&
    !store.frameless
  );
}
