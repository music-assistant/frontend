import { serverClient } from "./serverClient";
import type { SessionRun } from "./useRoomCorrectionSession";

/** The commands that move a session through its measuring steps. */
export function useMeasuring(sessionId: () => string, run: SessionRun) {
  return {
    measure: () => run(() => serverClient.measure(sessionId())),
    startLevel: () => run(() => serverClient.startLevel(sessionId())),
    stopLevel: () => run(() => serverClient.stopLevel(sessionId())),
    continueAnyway: () => run(() => serverClient.continueAnyway(sessionId())),
    // sent while the slider moves, so it leaves the buttons as they are
    setVolume: (volume: number) =>
      run(() => serverClient.setVolume(sessionId(), volume), {
        markBusy: false,
      }),
    skipSpot: () => run(() => serverClient.skipSpot(sessionId())),
    measureAgain: (index: number) =>
      run(() => serverClient.measureAgain(sessionId(), index)),
    finish: () => run(() => serverClient.finish(sessionId())),
  };
}
