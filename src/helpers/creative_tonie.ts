import type {
  CreativeTonie,
  CreativeTonieDraftEntry,
} from "@/plugins/api/interfaces";

// the plugin is single instance, so the server uses its domain as instance id
export const CREATIVE_TONIE_DOMAIN = "creative_tonie";

// the music sources whose tracks can go on a tonie: the user's own files, the
// same rule the server applies (audio of a streaming service is never exported)
export const OWN_FILE_DOMAINS: readonly string[] = ["filesystem_local"];

/**
 * Return the entries with the ones of `keys` moved one place up (`delta` -1)
 * or down (`delta` 1). Each selected entry swaps with the unselected one next
 * to it, so a selection at the edge stays where it is and the rest closes up.
 */
export function moveKeys<T extends { key: string }>(
  entries: readonly T[],
  keys: ReadonlySet<string>,
  delta: -1 | 1,
): T[] {
  const result = [...entries];
  const indexes = result.map((_, index) => index);
  if (delta === 1) indexes.reverse();
  for (const index of indexes) {
    const other = index + delta;
    if (other < 0 || other >= result.length) continue;
    if (keys.has(result[index].key) && !keys.has(result[other].key)) {
      [result[index], result[other]] = [result[other], result[index]];
    }
  }
  return result;
}

/** The keys from the entry of `fromKey` to the one of `toKey`, both included. */
export function keyRange<T extends { key: string }>(
  entries: readonly T[],
  fromKey: string,
  toKey: string,
): string[] {
  const from = entries.findIndex((entry) => entry.key === fromKey);
  const to = entries.findIndex((entry) => entry.key === toKey);
  if (to < 0) return [];
  if (from < 0) return [toKey];
  const [start, end] = from < to ? [from, to] : [to, from];
  return entries.slice(start, end + 1).map((entry) => entry.key);
}

// the tempo steps offered, and the precision of a suggested tempo
export const TEMPO_STEPS: readonly number[] = [1, 1.03, 1.05, 1.08, 1.1, 1.15];
const TEMPO_PRECISION = 100;

/** The playing time of a draft once saved, in seconds, with new tracks at `tempo`. */
export function draftSeconds(
  entries: readonly CreativeTonieDraftEntry[],
  tempo = 1,
): number {
  return entries.reduce(
    (total, entry) =>
      total + (entry.type === "new" ? entry.seconds / tempo : entry.seconds),
    0,
  );
}

/**
 * The smallest tempo, in steps of 1 %, at which the new tracks of a draft fit
 * on the tonie: 1 when they fit as they are, null when not even `maxTempo` is
 * enough.
 */
export function fittingTempo(
  entries: readonly CreativeTonieDraftEntry[],
  tonie: CreativeTonie,
  maxTempo: number,
): number | null {
  if (draftSeconds(entries) <= tonie.seconds_max) return 1;
  const kept = draftSeconds(entries.filter((entry) => entry.type !== "new"));
  const added = draftSeconds(entries.filter((entry) => entry.type === "new"));
  const room = tonie.seconds_max - kept;
  if (room <= 0 || added <= 0) return null;
  const tempo = Math.ceil((added / room) * TEMPO_PRECISION) / TEMPO_PRECISION;
  return tempo <= maxTempo ? tempo : null;
}

/** A tempo as percent faster, "+6 %" for 1.06. */
export function tempoPercent(tempo: number): number {
  return Math.round((tempo - 1) * TEMPO_PRECISION);
}

/** How full a tonie would be with a draft, in percent (above 100 when it does not fit). */
export function fillPercent(seconds: number, tonie: CreativeTonie): number {
  if (tonie.seconds_max <= 0) return 0;
  return Math.round((seconds / tonie.seconds_max) * 100);
}

/** Whether a draft fits on its tonie, in playing time and number of chapters. */
export function draftFits(
  entries: readonly CreativeTonieDraftEntry[],
  tonie: CreativeTonie,
  tempo = 1,
): boolean {
  return (
    draftSeconds(entries, tempo) <= tonie.seconds_max &&
    entries.length <= tonie.chapters_max
  );
}

/** Whether the tonie is being saved right now. */
export function isSaving(tonie: CreativeTonie | undefined): boolean {
  return tonie?.job?.state === "queued" || tonie?.job?.state === "running";
}
