import { onScopeDispose, ref, watch } from "vue";
import { toast } from "vue-sonner";
import { commandErrorMessage } from "@/helpers/room_correction";
import api, { ConnectionState } from "@/plugins/api";
import { serverClient } from "./serverClient";
import type { BlindAction, BlindBlock } from "./types";

/** The blind block of a session, as the server has it. */
export function useBlindCompare(sessionId: () => string) {
  const blind = ref<BlindBlock | null>(null);
  // whether the server told if a block exists, or failed to
  const loaded = ref(false);
  // the server ended a running block, as a change of the sound or of the group does
  const dropped = ref(false);
  let unsubscribe: (() => void) | undefined;
  // the server can send an event ahead of an older reply, so a reply after an event is dropped
  let events = 0;

  function show(current: BlindBlock | null) {
    if (!current && blind.value && !blind.value.result) dropped.value = true;
    blind.value = current;
    loaded.value = true;
  }

  async function load(id: string) {
    const seen = events;
    try {
      const current = await serverClient.blindGet(id);
      if (id === sessionId() && events === seen) show(current);
    } catch (err) {
      if (id === sessionId()) loaded.value = true;
      toast.error(commandErrorMessage(err));
    }
  }

  watch(
    sessionId,
    async (id) => {
      unsubscribe?.();
      blind.value = null;
      loaded.value = false;
      unsubscribe = serverClient.subscribeBlind(id, (updated) => {
        events++;
        show(updated);
      });
      await load(id);
    },
    { immediate: true },
  );
  // events sent while the connection was down are lost
  watch(
    () => api.state.value === ConnectionState.INITIALIZED,
    (connected) => {
      if (connected) void load(sessionId());
    },
  );
  onScopeDispose(() => unsubscribe?.());

  /** Runs a step of the block, resolving to false when the server refused it. */
  async function act(action: BlindAction): Promise<boolean> {
    const id = sessionId();
    const seen = events;
    dropped.value = false;
    try {
      let updated: BlindBlock | null;
      if (action.kind === "start") {
        updated = await serverClient.blindStart(id, action.sounds);
      } else if (action.kind === "play") {
        updated = await serverClient.blindPlay(id, action.label);
      } else if (action.kind === "answer") {
        updated = await serverClient.blindAnswer(id, action.answer);
      } else {
        updated = await serverClient.blindStop(id);
      }
      if (events === seen) blind.value = updated;
      return true;
    } catch (err) {
      // the refusal's own text says why the block ended
      dropped.value = false;
      toast.error(commandErrorMessage(err));
      return false;
    }
  }

  return { blind, loaded, dropped, act };
}
