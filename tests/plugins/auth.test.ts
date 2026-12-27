import { isAutoLaunchAllowed } from "@/helpers/login_page";
import { Scope, UserRole } from "@/plugins/api/interfaces";
import { AuthManager } from "@/plugins/auth";
import { store } from "@/plugins/store";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { user } from "../fixtures/user";

const { localStorageMock, sessionStorageMock } = vi.hoisted(() => {
  const createStorage = () => {
    const values = new Map<string, string>();
    return {
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => {
        values.delete(key);
      },
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
  };
  const localStorageMock = createStorage();
  const sessionStorageMock = createStorage();
  vi.stubGlobal("localStorage", localStorageMock);
  vi.stubGlobal("sessionStorage", sessionStorageMock);
  return { localStorageMock, sessionStorageMock };
});

describe("AuthManager guest sessions", () => {
  beforeEach(() => {
    localStorageMock.clear();
    sessionStorageMock.clear();
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("migrates a legacy persistent guest token to the current tab", () => {
    const guestToken = createToken("guest-token-1", "party_guest");
    localStorage.setItem("ma_access_token", guestToken);

    const authManager = new AuthManager();

    expect(authManager.getToken()).toBe(guestToken);
    expect(authManager.isGuestAccessSession()).toBe(true);
    expect(localStorage.getItem("ma_access_token")).toBeNull();
    expect(sessionStorage.getItem("ma_guest_access_token")).toBe(guestToken);
  });

  it("keeps the regular token while guest access is active in the tab", () => {
    const regularToken = createToken("regular-token", "admin");
    const guestToken = createToken("guest-token", "music_quiz_guest");
    localStorage.setItem("ma_access_token", regularToken);
    const authManager = new AuthManager();

    authManager.setToken(guestToken);
    sessionStorage.setItem("ma_guest_remote_id", "guest-remote-id");
    sessionStorage.setItem(
      "ma_guest_server_address",
      "http://guest-server:8095",
    );

    expect(authManager.getToken()).toBe(guestToken);
    expect(localStorage.getItem("ma_access_token")).toBe(regularToken);
    expect(sessionStorage.getItem("ma_guest_access_token")).toBe(guestToken);

    authManager.clearGuestSession();

    expect(authManager.getToken()).toBe(regularToken);
    expect(authManager.isGuestAccessSession()).toBe(false);
    expect(sessionStorage.getItem("ma_guest_access_token")).toBeNull();
    expect(sessionStorage.getItem("ma_guest_remote_id")).toBeNull();
    expect(sessionStorage.getItem("ma_guest_server_address")).toBeNull();
  });

  it("returns only a saved regular token for session reuse", () => {
    const authManager = new AuthManager();
    const regularToken = createToken("regular-token", "admin");
    const connectionIdentity = "local:http://music-assistant:8095";
    authManager.setToken(regularToken, connectionIdentity);

    expect(authManager.getPersistentToken(connectionIdentity)).toBe(
      regularToken,
    );
    expect(
      authManager.getPersistentToken("local:http://other-server:8095"),
    ).toBeNull();

    authManager.setToken(createToken("guest-token", "party_guest"));
    expect(authManager.getPersistentToken(connectionIdentity)).toBe(
      regularToken,
    );
  });

  it("does not reuse an unbound regular token", () => {
    const authManager = new AuthManager();
    const regularToken = createToken("regular-token", "admin");
    const connectionIdentity = "local:http://music-assistant:8095";
    authManager.setToken(regularToken);

    expect(authManager.getPersistentToken(connectionIdentity)).toBeNull();

    authManager.bindPersistentToken(connectionIdentity);
    expect(authManager.getPersistentToken(connectionIdentity)).toBe(
      regularToken,
    );
  });

  it("uses a stored token only for the server it was stored for", () => {
    const token = createToken("regular-token", "admin");
    new AuthManager().setToken(token, "local:http://music-assistant:8095");

    const authManager = new AuthManager();

    expect(authManager.getTokenFor("local:http://music-assistant:8095")).toBe(
      token,
    );
    expect(
      authManager.getTokenFor("remote:ABCDEFGH1234512345ABCDEFGH"),
    ).toBeNull();
    expect(authManager.getTokenFor(undefined)).toBeNull();
    // it stays stored for its own server
    expect(authManager.getToken()).toBe(token);
  });

  it.each([
    { kind: "regular", username: "admin", remote: false },
    { kind: "party guest", username: "party_guest", remote: true },
    { kind: "quiz guest", username: "music_quiz_guest", remote: true },
    { kind: "dashboard viewer", username: "dashboard_viewer", remote: true },
  ])(
    "uses a $kind token without a recorded server over a remote ID: $remote",
    ({ username, remote }) => {
      const token = createToken("the-token", username);
      const authManager = new AuthManager();
      authManager.setToken(token);

      expect(authManager.getTokenFor("local:http://server-a:8095")).toBe(token);
      expect(authManager.getTokenFor("remote:ABCDEFGH1234512345ABCDEFGH")).toBe(
        remote ? token : null,
      );
    },
  );

  it("uses a token without a recorded server until one is bound to it", () => {
    const token = createToken("regular-token", "admin");
    const authManager = new AuthManager();
    authManager.setToken(token);

    expect(authManager.getTokenFor("local:http://server-a:8095")).toBe(token);
    expect(authManager.getTokenFor("local:http://server-b:8095")).toBe(token);

    authManager.bindPersistentToken("local:http://server-a:8095");

    expect(authManager.getTokenFor("local:http://server-a:8095")).toBe(token);
    expect(authManager.getTokenFor("local:http://server-b:8095")).toBeNull();
  });

  it("keeps the server a token is bound to", () => {
    const authManager = new AuthManager();
    authManager.setToken(
      createToken("regular-token", "admin"),
      "local:http://server-a:8095",
    );

    authManager.bindPersistentToken("local:http://server-b:8095");

    expect(authManager.getTokenFor("local:http://server-b:8095")).toBeNull();
    expect(localStorage.getItem("ma_access_token_connection")).toBe(
      "local:http://server-a:8095",
    );
  });

  it("keeps using its own token after another tab stored one for another server", () => {
    const token = createToken("regular-token", "admin");
    const authManager = new AuthManager();
    authManager.setToken(token, "local:http://server-a:8095");

    new AuthManager().setToken(
      createToken("other-token", "admin"),
      "local:http://server-b:8095",
    );

    expect(authManager.getTokenFor("local:http://server-a:8095")).toBe(token);
  });

  it("holds only the regular token to its server while guest access is active", () => {
    const regularToken = createToken("regular-token", "admin");
    const guestToken = createToken("guest-token", "party_guest");
    const authManager = new AuthManager();
    authManager.setToken(regularToken, "local:http://server-a:8095");
    authManager.setToken(guestToken);

    expect(authManager.getTokenFor("local:http://server-b:8095")).toBe(
      guestToken,
    );

    authManager.clearGuestSession();

    expect(authManager.getTokenFor("local:http://server-b:8095")).toBeNull();
    expect(authManager.getTokenFor("local:http://server-a:8095")).toBe(
      regularToken,
    );
  });

  it("stores a dashboard viewer token like a guest token", () => {
    const regularToken = createToken("regular-token", "admin");
    const dashboardToken = createToken("dashboard-token", "dashboard_viewer");
    localStorage.setItem("ma_access_token", regularToken);
    const authManager = new AuthManager();

    authManager.setToken(dashboardToken);

    expect(authManager.isDashboardViewer()).toBe(true);
    expect(authManager.isGuestAccessSession()).toBe(false);
    expect(authManager.getToken()).toBe(dashboardToken);
    expect(localStorage.getItem("ma_access_token")).toBe(regularToken);
    expect(sessionStorage.getItem("ma_guest_access_token")).toBe(
      dashboardToken,
    );
  });

  it("restores a stored dashboard viewer token on reload", () => {
    const dashboardToken = createToken("dashboard-token", "dashboard_viewer");
    sessionStorage.setItem("ma_guest_access_token", dashboardToken);

    const authManager = new AuthManager();

    expect(authManager.getToken()).toBe(dashboardToken);
    expect(authManager.isDashboardViewer()).toBe(true);
  });

  it("clears persistent and guest credentials on full logout", () => {
    const authManager = new AuthManager();
    authManager.setToken(createToken("regular-token", "admin"));

    authManager.clearAuth();

    expect(authManager.getToken()).toBeNull();
    expect(localStorage.getItem("ma_access_token")).toBeNull();
    expect(localStorage.getItem("ma_access_token_connection")).toBeNull();
    expect(sessionStorage.getItem("ma_guest_access_token")).toBeNull();
  });

  it("restores the saved regular token when a dashboard viewer session is cleared", () => {
    const regularToken = createToken("regular-token", "admin");
    const dashboardToken = createToken("dashboard-token", "dashboard_viewer");
    localStorage.setItem("ma_access_token", regularToken);
    const authManager = new AuthManager();
    authManager.setToken(dashboardToken);

    authManager.clearGuestSession();

    expect(authManager.getToken()).toBe(regularToken);
    expect(authManager.isDashboardViewer()).toBe(false);
    expect(sessionStorage.getItem("ma_guest_access_token")).toBeNull();
  });

  describe("endRejectedGuestSession", () => {
    it("reports no guest session and writes no marker for a regular session", () => {
      const authManager = new AuthManager();
      authManager.setToken(createToken("regular-token", "admin"));

      expect(authManager.endRejectedGuestSession()).toEqual({
        outcome: "no-guest-session",
      });
      expect(sessionStorage.getItem("ma_guest_session_ended")).toBeNull();
    });

    it("restores the device's own session and writes no marker when one is saved", () => {
      const regularToken = createToken("regular-token", "admin");
      const guestToken = createToken("guest-token", "party_guest");
      localStorage.setItem("ma_access_token", regularToken);
      const authManager = new AuthManager();
      authManager.setToken(guestToken);
      const reloadSpy = vi
        .spyOn(window.location, "reload")
        .mockImplementation(() => {});

      const result = authManager.endRejectedGuestSession();

      expect(result).toEqual({ outcome: "own-session-restored" });
      expect(reloadSpy).toHaveBeenCalledOnce();
      expect(authManager.getToken()).toBe(regularToken);
      expect(sessionStorage.getItem("ma_guest_session_ended")).toBeNull();

      reloadSpy.mockRestore();
    });

    it("records the ended kind when no regular session is saved", () => {
      const guestToken = createToken("guest-token", "party_guest");
      const authManager = new AuthManager();
      authManager.setToken(guestToken);

      const result = authManager.endRejectedGuestSession();

      expect(result).toEqual({ outcome: "ended", kind: "party" });
      expect(sessionStorage.getItem("ma_guest_session_ended")).toBe("party");
    });
  });

  it.each([
    { username: "party_guest", isGuest: true },
    { username: "music_quiz_guest", isGuest: true },
    { username: "dashboard_viewer", isGuest: true },
    { username: "someone", role: "guest", isGuest: false },
    { username: "someone", role: "user", isGuest: false },
    { username: "someone", isGuest: false },
  ])(
    "tells whether a token is one of a guest session: %o",
    ({ isGuest, ...claims }) => {
      const token = `header.${btoa(JSON.stringify(claims))}.signature`;

      expect(new AuthManager().isGuestSessionToken(token)).toBe(isGuest);
    },
  );

  it("does not take a token without claims for one of a guest session", () => {
    expect(new AuthManager().isGuestSessionToken("not-a-jwt")).toBe(false);
  });

  it("drops both join codes but keeps the remote id when returning to the app", () => {
    window.history.replaceState(
      {},
      "",
      "/?join=ABCD1234&dashboard=WXYZ5678&remote_id=REMOTE#/guest",
    );
    const authManager = new AuthManager();
    const reloadSpy = vi
      .spyOn(window.location, "reload")
      .mockImplementation(() => {});

    authManager.returnToFullApp();

    // a guest who leaves is not taken to a sign-in method
    expect(isAutoLaunchAllowed()).toBe(false);
    expect(window.location.search).not.toContain("join");
    expect(window.location.search).not.toContain("dashboard");
    expect(window.location.search).toContain("remote_id=REMOTE");
    expect(window.location.hash).toBe("#/discover");

    reloadSpy.mockRestore();
  });

  it("resets the route on logout so the next user starts at discover", async () => {
    window.history.replaceState(
      {},
      "",
      "/?remote_id=REMOTE#/artists/library/1",
    );
    const authManager = new AuthManager();
    const reloadSpy = vi
      .spyOn(window.location, "reload")
      .mockImplementation(() => {});

    await authManager.logout();

    // signing out is not followed by a sign-in that opens by itself
    expect(isAutoLaunchAllowed()).toBe(false);

    expect(window.location.hash).toBe("#/discover");
    expect(window.location.search).toContain("remote_id=REMOTE");
    expect(reloadSpy).toHaveBeenCalledOnce();

    reloadSpy.mockRestore();
  });
});

describe("AuthManager scopes", () => {
  beforeEach(() => {
    store.currentUser = undefined;
    store.roleScopes = {};
  });

  it("grants a scope its role holds", () => {
    store.currentUser = user({ role: UserRole.USER });
    store.roleScopes = { user: [Scope.CONFIG_PROVIDERS_OWN] };

    expect(new AuthManager().hasScope(Scope.CONFIG_PROVIDERS_OWN)).toBe(true);
  });

  it("grants every scope to a role holding the wildcard", () => {
    store.currentUser = user({ role: UserRole.ADMIN });
    store.roleScopes = { admin: [Scope.ALL] };

    expect(new AuthManager().hasScope(Scope.CONFIG_PROVIDERS_OWN)).toBe(true);
  });

  it("denies a scope its role does not hold", () => {
    store.currentUser = user({ role: UserRole.USER });
    store.roleScopes = { user: [Scope.LIBRARY_READ] };

    expect(new AuthManager().hasScope(Scope.CONFIG_PROVIDERS_OWN)).toBe(false);
  });

  it("denies every scope to a role the server did not list", () => {
    store.currentUser = user({ role: "power_user" });
    store.roleScopes = { admin: [Scope.ALL] };

    expect(new AuthManager().hasScope(Scope.LIBRARY_READ)).toBe(false);
  });

  it("denies every scope when nobody is signed in", () => {
    store.roleScopes = { admin: [Scope.ALL] };

    expect(new AuthManager().hasScope(Scope.LIBRARY_READ)).toBe(false);
  });
});

function createToken(jti: string, username: string): string {
  const payload = btoa(
    JSON.stringify({
      sub: "user-id",
      jti,
      username,
      role: username.endsWith("_guest") ? "guest" : "admin",
    }),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `header.${payload}.signature`;
}
