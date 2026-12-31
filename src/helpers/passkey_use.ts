const STORAGE_KEY = "ma_passkey_used";

/**
 * Whether this browser signed in to a server with a passkey, or added one there,
 * before.
 *
 * :param serverId: The server_id of the server.
 */
export function isPasskeyUseRemembered(serverId: string | undefined): boolean {
  return serverId !== undefined && getServers().includes(serverId);
}

/**
 * Remember that this browser has a passkey for a server.
 *
 * :param serverId: The server_id of the server.
 */
export function rememberPasskeyUse(serverId: string | undefined): void {
  if (serverId === undefined || isPasskeyUseRemembered(serverId)) return;
  storeServers([...getServers(), serverId]);
}

/**
 * Forget that this browser has a passkey for a server.
 *
 * :param serverId: The server_id of the server.
 */
export function forgetPasskeyUse(serverId: string | undefined): void {
  if (!isPasskeyUseRemembered(serverId)) return;
  storeServers(getServers().filter((server) => server !== serverId));
}

function storeServers(servers: unknown[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(servers));
}

function getServers(): unknown[] {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}
