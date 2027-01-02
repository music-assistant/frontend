interface NamedItem {
  name: string;
  subtitle?: string | null;
}

/** The name of an item, for an audiobook with its subtitle. */
export function getFullName(item: NamedItem): string {
  return item.subtitle ? `${item.name} | ${item.subtitle}` : item.name;
}
