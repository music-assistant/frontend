import type { DashboardConnectionTarget } from "@/helpers/dashboard_connection";
import {
  GUEST_REMOTE_ID_STORAGE_KEY,
  GUEST_SERVER_ADDRESS_STORAGE_KEY,
  PENDING_JOIN_CODE_STORAGE_KEY,
} from "@/helpers/guest_session";
import { authManager } from "@/plugins/auth";
import { remoteConnectionManager } from "@/plugins/remote";

// Storage keys
export const STORAGE_KEY_SERVER_ADDRESS = "mass_server_address";
export const STORAGE_KEY_REMOTE_ID = "mass_remote_id";

/** Whether this tab belongs to a guest or a dashboard viewer, or is about to. */
export function hasGuestConnectionContext(): boolean {
  return (
    authManager.isGuestAccessSession() ||
    authManager.isDashboardViewer() ||
    sessionStorage.getItem(PENDING_JOIN_CODE_STORAGE_KEY) !== null ||
    new URLSearchParams(window.location.search).has("join") ||
    new URLSearchParams(window.location.search).has("dashboard")
  );
}

/** Remember the server address; a guest's only for the session of this tab. */
export function rememberServerAddress(address: string): void {
  if (hasGuestConnectionContext()) {
    sessionStorage.setItem(GUEST_SERVER_ADDRESS_STORAGE_KEY, address);
    return;
  }
  localStorage.setItem(STORAGE_KEY_SERVER_ADDRESS, address);
}

/** Remember the remote ID; a guest's only for the session of this tab. */
export function rememberRemoteId(remoteId: string): void {
  if (hasGuestConnectionContext()) {
    sessionStorage.setItem(GUEST_REMOTE_ID_STORAGE_KEY, remoteId);
    return;
  }
  localStorage.setItem(STORAGE_KEY_REMOTE_ID, remoteId);
}

/** Return the server address that was remembered last, the one of a guest first. */
export function getStoredServerAddress(): string | null {
  if (hasGuestConnectionContext()) {
    const guestAddress = sessionStorage.getItem(
      GUEST_SERVER_ADDRESS_STORAGE_KEY,
    );
    if (guestAddress) return guestAddress;
  }
  return localStorage.getItem(STORAGE_KEY_SERVER_ADDRESS);
}

/** Return the remote ID that was remembered last, the one of a guest first. */
export function getStoredRemoteId(): string | null {
  if (hasGuestConnectionContext()) {
    const guestRemoteId = sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY);
    if (guestRemoteId) return guestRemoteId;
  }
  return (
    remoteConnectionManager.getStoredRemoteId() ||
    localStorage.getItem(STORAGE_KEY_REMOTE_ID)
  );
}

/** Keep where the server was found; only a known local address is picked up after a reload. */
export function rememberDashboardConnection({
  localUrl,
  remoteId,
}: DashboardConnectionTarget): void {
  if (!localUrl) return;
  rememberServerAddress(localUrl);
  if (remoteId) rememberRemoteId(remoteId);
}

/** Where the dashboard viewer of this tab found its server, for a reload. */
export function getRememberedDashboardConnection(): DashboardConnectionTarget | null {
  const localUrl = sessionStorage.getItem(GUEST_SERVER_ADDRESS_STORAGE_KEY);
  if (!authManager.isDashboardViewer() || !localUrl) return null;
  return {
    localUrl,
    remoteId: sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY),
  };
}

/** Keep a guest's server address for this browser, and forget what the guest used. */
export function promoteGuestConnectionContext(): void {
  const guestAddress = sessionStorage.getItem(GUEST_SERVER_ADDRESS_STORAGE_KEY);
  if (guestAddress) {
    localStorage.setItem(STORAGE_KEY_SERVER_ADDRESS, guestAddress);
  }
  sessionStorage.removeItem(GUEST_SERVER_ADDRESS_STORAGE_KEY);
  sessionStorage.removeItem(GUEST_REMOTE_ID_STORAGE_KEY);
}
