// Which media items a player was asked to play and did not start yet, shared by
// every card, row and play button so each can show progress on its own item.
import { store } from "@/plugins/store";
import { reactive } from "vue";

// how many requests are on their way, by player and item
const starting = reactive(new Map<string, number>());

/**
 * Follow which media items are about to play on the active player, by uri.
 */
export function useStartingItems() {
  return { isStarting, markStarting };
}

/**
 * Whether the active player was asked to play the item with this uri and did
 * not start it yet.
 */
function isStarting(uri: string): boolean {
  return starting.has(startKey(uri));
}

/**
 * Mark the items with these uris as about to play on the active player, until
 * the returned function is called.
 */
function markStarting(uris: string[]): () => void {
  const keys = uris.map(startKey);
  for (const key of keys) starting.set(key, (starting.get(key) ?? 0) + 1);
  return () => {
    for (const key of keys) {
      const left = (starting.get(key) ?? 0) - 1;
      if (left > 0) starting.set(key, left);
      else starting.delete(key);
    }
  };
}

function startKey(uri: string): string {
  return `${store.activePlayer?.player_id} ${uri}`;
}
