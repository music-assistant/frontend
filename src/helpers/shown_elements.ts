const HIDDEN =
  '[hidden], [aria-hidden="true"], [data-state="closed"], [style*="display: none"]';

/** Whether the page shows an element that matches the selector, such as an open dialog. */
export function isShown(selector: string): boolean {
  return [...document.querySelectorAll(selector)].some(
    (element) => !element.closest(HIDDEN),
  );
}
