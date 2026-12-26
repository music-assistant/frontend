import {
  GUEST_REMOTE_ID_STORAGE_KEY,
  GUEST_SERVER_ADDRESS_STORAGE_KEY,
  setPendingGuestAuth,
} from "@/helpers/guest_session";
import {
  getRememberedDashboardConnection,
  getStoredRemoteId,
  getStoredServerAddress,
  promoteGuestConnectionContext,
  rememberDashboardConnection,
  rememberRemoteId,
  rememberServerAddress,
  STORAGE_KEY_REMOTE_ID,
  STORAGE_KEY_SERVER_ADDRESS,
} from "@/helpers/remembered_connection";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ADDRESS = "http://ma.local:8095";
const OTHER_ADDRESS = "http://other.local:8095";
const REMOTE_ID = "ABCDEFGHJKLMNPQRSTUVWXYZ23";

const mocks = vi.hoisted(() => ({
  isDashboardViewer: vi.fn(),
  isGuestAccessSession: vi.fn(),
  getStoredRemoteId: vi.fn(),
}));

vi.mock("@/plugins/auth", () => ({
  authManager: {
    isDashboardViewer: mocks.isDashboardViewer,
    isGuestAccessSession: mocks.isGuestAccessSession,
  },
}));

vi.mock("@/plugins/remote", () => ({
  remoteConnectionManager: { getStoredRemoteId: mocks.getStoredRemoteId },
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mocks.isDashboardViewer.mockReturnValue(false);
  mocks.isGuestAccessSession.mockReturnValue(false);
  mocks.getStoredRemoteId.mockReturnValue(null);
});

describe("a regular session", () => {
  it("remembers the connection for this browser", () => {
    rememberServerAddress(ADDRESS);
    rememberRemoteId(REMOTE_ID);

    expect(localStorage.getItem(STORAGE_KEY_SERVER_ADDRESS)).toBe(ADDRESS);
    expect(localStorage.getItem(STORAGE_KEY_REMOTE_ID)).toBe(REMOTE_ID);
    expect(sessionStorage.length).toBe(0);
    expect(getStoredServerAddress()).toBe(ADDRESS);
    expect(getStoredRemoteId()).toBe(REMOTE_ID);
  });

  it("prefers the remote ID of the remote connection itself", () => {
    rememberRemoteId(REMOTE_ID);
    mocks.getStoredRemoteId.mockReturnValue("NEWER");

    expect(getStoredRemoteId()).toBe("NEWER");
  });

  it("ignores what a guest left in this tab", () => {
    sessionStorage.setItem(GUEST_SERVER_ADDRESS_STORAGE_KEY, OTHER_ADDRESS);
    rememberServerAddress(ADDRESS);

    expect(getStoredServerAddress()).toBe(ADDRESS);
  });
});

describe("a guest", () => {
  beforeEach(() => {
    localStorage.setItem(STORAGE_KEY_SERVER_ADDRESS, ADDRESS);
    setPendingGuestAuth("ABCD1234", "local");
  });

  it("remembers the connection for this tab only", () => {
    expect(getStoredServerAddress()).toBe(ADDRESS);

    rememberServerAddress(OTHER_ADDRESS);
    rememberRemoteId(REMOTE_ID);

    expect(getStoredServerAddress()).toBe(OTHER_ADDRESS);
    expect(getStoredRemoteId()).toBe(REMOTE_ID);
    expect(localStorage.getItem(STORAGE_KEY_SERVER_ADDRESS)).toBe(ADDRESS);
    expect(localStorage.getItem(STORAGE_KEY_REMOTE_ID)).toBeNull();
  });

  it("hands its server address to the regular session", () => {
    rememberServerAddress(OTHER_ADDRESS);
    rememberRemoteId(REMOTE_ID);

    promoteGuestConnectionContext();

    expect(localStorage.getItem(STORAGE_KEY_SERVER_ADDRESS)).toBe(
      OTHER_ADDRESS,
    );
    expect(sessionStorage.getItem(GUEST_SERVER_ADDRESS_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(GUEST_REMOTE_ID_STORAGE_KEY)).toBeNull();
  });
});

describe("a dashboard viewer", () => {
  beforeEach(() => mocks.isDashboardViewer.mockReturnValue(true));

  it("finds both ways to its server again", () => {
    const target = { localUrl: ADDRESS, remoteId: REMOTE_ID };
    rememberDashboardConnection(target);

    expect(getRememberedDashboardConnection()).toEqual(target);
    expect(localStorage.length).toBe(0);
  });

  it("remembers nothing without a local address", () => {
    rememberDashboardConnection({ localUrl: null, remoteId: REMOTE_ID });

    expect(sessionStorage.length).toBe(0);
    expect(getRememberedDashboardConnection()).toBeNull();
  });
});
