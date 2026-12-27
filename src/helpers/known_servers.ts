import { createRemoteConnectionIdentity } from "@/helpers/connection_identity";

const STORAGE_KEY = "ma_known_servers";

/**
 * Whether an account has signed in to a server over Remote Access on this
 * device before. A guest session does not count.
 *
 * :param remoteId: The remote ID of the server, in any notation.
 */
export function isKnownServer(remoteId: string | null): boolean {
  const server = createRemoteConnectionIdentity(remoteId);
  return server !== undefined && getKnownServers().includes(server);
}

/**
 * Remember that an account has signed in to a server over Remote Access.
 *
 * :param remoteId: The remote ID of the server, in any notation.
 */
export function rememberKnownServer(remoteId: string | null): void {
  const server = createRemoteConnectionIdentity(remoteId);
  if (!server || isKnownServer(remoteId)) return;
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([...getKnownServers(), server]),
  );
}

function getKnownServers(): unknown[] {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}
