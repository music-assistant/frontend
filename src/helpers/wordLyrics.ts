import type { MediaItemLyrics } from "@/plugins/api/interfaces";

/** The word-level lyrics document the player can follow, if any. */
export function findWordDocument(
  documents: readonly MediaItemLyrics[] | null | undefined,
): MediaItemLyrics | undefined {
  return (
    documents?.find((doc) => (doc.kind ?? "main") === "main") ?? documents?.[0]
  );
}

/** Whether the chosen document carries word timings. */
export function hasWordTimings(
  documents: readonly MediaItemLyrics[] | null | undefined,
): boolean {
  return !!findWordDocument(documents)?.lines.some(
    (line) => line.words?.length,
  );
}

/** Whether the chosen document carries line or word start times. */
export function hasWordLineTimings(
  documents: readonly MediaItemLyrics[] | null | undefined,
): boolean {
  return !!findWordDocument(documents)?.lines.some(
    (line) =>
      line.start != null ||
      line.words?.some((word) => word.start != null) === true,
  );
}
