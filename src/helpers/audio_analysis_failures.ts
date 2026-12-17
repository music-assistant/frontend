const SCHEME_SEPARATOR = "://";

/**
 * The title of a failed item: its name, or the file name when the item could
 * not be looked up and the name is still the item id. A URL stays whole.
 */
export function failureTitle(name: string, itemId: string): string {
  if (name !== itemId || itemId.includes(SCHEME_SEPARATOR)) return name;
  return itemId.slice(itemId.lastIndexOf("/") + 1);
}
