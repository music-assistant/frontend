/**
 * Return the players of a list that a section header goes above, with the
 * section each one starts, by player id.
 *
 * A header goes above the first player of each section, and only when the list
 * holds players of more than one section; players without a section, such as
 * the ones kept on top of the list, get none.
 *
 * @param players - The players in list order.
 * @param sectionOf - The section a player is listed in, if any.
 */
export function getSectionHeaders<Section extends string>(
  players: readonly { player_id: string }[],
  sectionOf: (playerId: string) => Section | undefined,
): Map<string, Section> {
  const headers = new Map<string, Section>();
  const seen = new Set<Section>();
  for (const { player_id } of players) {
    const section = sectionOf(player_id);
    if (section === undefined || seen.has(section)) continue;
    seen.add(section);
    headers.set(player_id, section);
  }
  return seen.size > 1 ? headers : new Map();
}
