import { ref } from "vue";
import { serverClient } from "./serverClient";
import type {
  RoomCorrectionOptions,
  RoomCorrectionSession,
  RoomCorrectionSound,
  RoomCorrectionVariant,
} from "./types";
import type { SessionRun } from "./useRoomCorrectionSession";

/** Previewing a result and designing it again for another sound or other options. */
export function useResultDesign(
  session: () => RoomCorrectionSession | null,
  run: SessionRun,
) {
  // a design request the server has not answered yet
  const designing = ref(false);
  // changes made while a design runs, sent together once it is done
  let queued: {
    sound: Partial<RoomCorrectionSound>;
    options: RoomCorrectionOptions;
  } | null = null;

  const sessionId = () => session()?.session_id ?? "";

  const preview = (variant: RoomCorrectionVariant | null) =>
    run(() => serverClient.preview(sessionId(), variant));

  async function design(
    sound: Partial<RoomCorrectionSound> | null,
    options: RoomCorrectionOptions | null,
  ) {
    queued = {
      sound: { ...queued?.sound, ...sound },
      options: { ...queued?.options, ...options },
    };
    if (designing.value) return;
    designing.value = true;
    // the server replaces the whole sound, so a change goes on top of the last one it took
    let designed = session()?.result?.design.sound;
    while (queued && designed) {
      const next = queued;
      const base = designed;
      queued = null;
      await run(
        async () => {
          const updated = await serverClient.design(
            sessionId(),
            Object.keys(next.sound).length ? { ...base, ...next.sound } : null,
            Object.keys(next.options).length ? next.options : null,
          );
          designed = updated.result?.design.sound ?? base;
        },
        { markBusy: false },
      );
    }
    queued = null;
    designing.value = false;
  }

  return { designing, preview, design };
}
