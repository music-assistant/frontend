import { keyRange } from "@/helpers/creative_tonie";
import { computed, ref, watch, type Ref } from "vue";

interface Keyed {
  key: string;
}

/** The modifier keys of a click that change how it selects. */
export interface SelectModifiers {
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/**
 * A multi selection of list entries, as in a file manager: a click selects one
 * entry, ctrl or cmd adds or removes one, shift selects the range from the last
 * clicked entry. A checkbox toggles one, or a range with shift.
 */
export function useDraftSelection(entries: Ref<readonly Keyed[]>) {
  const selected = ref(new Set<string>());
  // the entry a shift click selects from
  const anchor = ref<string | null>(null);

  const count = computed(() => selected.value.size);
  const allSelected = computed(
    () => count.value > 0 && count.value === entries.value.length,
  );

  function selectRange(key: string, keep: boolean): void {
    const range = keyRange(entries.value, anchor.value ?? key, key);
    selected.value = new Set([...(keep ? selected.value : []), ...range]);
  }

  /** Select by a click on the entry of `key`. */
  function click(key: string, modifiers: SelectModifiers): void {
    if (modifiers.shiftKey && anchor.value) {
      selectRange(key, modifiers.ctrlKey || modifiers.metaKey);
      return;
    }
    if (modifiers.ctrlKey || modifiers.metaKey) {
      toggle(key);
      return;
    }
    selected.value = new Set([key]);
    anchor.value = key;
  }

  /** Add or remove the entry of `key`, or with shift the range up to it. */
  function toggle(key: string, shiftKey = false): void {
    if (shiftKey && anchor.value) {
      selectRange(key, true);
      return;
    }
    const next = new Set(selected.value);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    selected.value = next;
    anchor.value = key;
  }

  function selectAll(): void {
    selected.value = new Set(entries.value.map((entry) => entry.key));
  }

  function clear(): void {
    selected.value = new Set();
    anchor.value = null;
  }

  // entries that are gone (removed, saved, discarded) leave the selection
  watch(entries, (list) => {
    const present = new Set(list.map((entry) => entry.key));
    const kept = [...selected.value].filter((key) => present.has(key));
    if (kept.length !== selected.value.size) selected.value = new Set(kept);
    if (anchor.value && !present.has(anchor.value)) anchor.value = null;
  });

  return {
    selected,
    count,
    allSelected,
    click,
    toggle,
    selectAll,
    clear,
  };
}
