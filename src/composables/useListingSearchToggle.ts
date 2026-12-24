import { store } from "@/plugins/store";
import { useEventListener } from "@vueuse/core";
import { nextTick, ref, watch, type Ref } from "vue";

interface Focusable {
  focus: () => void;
}

/**
 * The search of a listing: a ListingSearch in its title bar and, on a phone, a
 * ListingSearchRow under it. Escape closes a search on show before the page's
 * back navigation sees it.
 *
 * :param text: The search text; setting it, e.g. when the page restores a
 *   kept search, opens the search.
 * :param shown: Whether the open search is on show, so Escape closes it.
 * Returns `open`, `field` and `row` to bind the field and the row to by ref,
 * `focus`, which puts the cursor in whichever of the two shows, `toggle` and
 * `close`, which also clears the text.
 */
export function useListingSearchToggle(
  text: Ref<string>,
  shown: () => boolean,
) {
  const open = ref(false);
  const field = ref<Focusable>();
  const row = ref<Focusable>();

  const focus = () => {
    nextTick(() => {
      (store.mobileLayout ? row : field).value?.focus();
    });
  };

  const close = () => {
    text.value = "";
    open.value = false;
  };

  const toggle = () => {
    if (open.value) return close();
    open.value = true;
    focus();
  };

  watch(text, (value) => {
    if (value) open.value = true;
  });

  useEventListener(document, "keydown", (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (!shown()) return;
    if (store.dialogActive || store.showPlayersMenu) return;
    e.preventDefault();
    close();
  });

  return { open, field, row, focus, toggle, close };
}
