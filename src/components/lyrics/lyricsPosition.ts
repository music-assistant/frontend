import type { ComputedRef, InjectionKey } from "vue";

/** The current playback position, injected so only the active line follows it. */
export const lyricsPositionKey: InjectionKey<ComputedRef<number | undefined>> =
  Symbol("lyricsPosition");
