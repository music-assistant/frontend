import { api } from "@/plugins/api";
import { EventType } from "@/plugins/api/interfaces";
import { useDebounceFn } from "@vueuse/core";
import { onBeforeUnmount, type Ref } from "vue";

// player_updated fires many times a second while something plays
const RELOAD_DELAY_MS = 500;

/**
 * Ask the server for the speakers again when a player changes, while the picker
 * is shown, so a speaker that is unmuted or switched on can be picked at once.
 */
export function useLiveEligiblePlayers(
  reload: () => Promise<unknown>,
  active: Ref<boolean>,
): void {
  const reloadSoon = useDebounceFn(() => {
    if (active.value) void reload();
  }, RELOAD_DELAY_MS);

  const unsubscribe = api.subscribe_multi(
    [
      EventType.PLAYER_ADDED,
      EventType.PLAYER_UPDATED,
      EventType.PLAYER_REMOVED,
    ],
    () => {
      if (active.value) void reloadSoon();
    },
  );
  onBeforeUnmount(unsubscribe);
}
