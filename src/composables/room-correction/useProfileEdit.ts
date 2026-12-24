import { ref } from "vue";
import { toast } from "vue-sonner";
import {
  commandErrorMessage,
  isUnsavedResult,
} from "@/helpers/room_correction";
import { serverClient } from "./serverClient";
import type { RoomCorrectionSession } from "./types";

/** Opening a saved profile to adjust it, which waits while the player has an unsaved result. */
export function useProfileEdit(
  playerId: () => string,
  edit: (profileId: string) => Promise<boolean | "unsaved">,
) {
  const opening = ref(false);
  const unsaved = ref<RoomCorrectionSession | null>(null);

  async function open(profileId: string) {
    unsaved.value = null;
    opening.value = true;
    if ((await edit(profileId)) === "unsaved") {
      try {
        const sessions = await serverClient.list(playerId());
        unsaved.value = sessions.find(isUnsavedResult) ?? null;
        // the unsaved result ended before the list came back
        if (!unsaved.value) await edit(profileId);
      } catch (err) {
        toast.error(commandErrorMessage(err));
      }
    }
    opening.value = false;
  }

  return { opening, unsaved, open };
}
