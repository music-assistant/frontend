const STORAGE_KEY = "ma_passkey_offer_declined";

/**
 * Whether a user turned the offer to add a passkey down on this device before.
 *
 * :param serverId: The server_id of the server the user is of.
 * :param userId: The user_id of the user.
 */
export function isPasskeyOfferDeclined(
  serverId: string,
  userId: string,
): boolean {
  return getDeclined().includes(toEntry(serverId, userId));
}

/**
 * Remember on this device that a user turned the offer to add a passkey down.
 *
 * :param serverId: The server_id of the server the user is of.
 * :param userId: The user_id of the user.
 */
export function declinePasskeyOffer(serverId: string, userId: string): void {
  if (isPasskeyOfferDeclined(serverId, userId)) return;
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([...getDeclined(), toEntry(serverId, userId)]),
  );
}

function toEntry(serverId: string, userId: string): string {
  return `${serverId}/${userId}`;
}

function getDeclined(): unknown[] {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}
