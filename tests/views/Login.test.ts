import Login from "@/views/Login.vue";
import type { MusicAssistantApi } from "@/plugins/api";
import {
  type AuthorizationStart,
  type SignInMethod,
  type SignInOptions,
  UserRole,
} from "@/plugins/api/interfaces";
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from "@vue/test-utils";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from "vitest";
import SignInMethodButton from "@/components/login/SignInMethodButton.vue";
import { HA_MAIN_WINDOW_NAME } from "@/helpers/embedded";
import {
  type ExternalLoginAnswer,
  saveRemoteSignIn,
  takeRemoteSignIn,
  takeReturnedLink,
} from "@/helpers/external_login";
import { isKnownServer, rememberKnownServer } from "@/helpers/known_servers";
import { preventAutoLaunch } from "@/helpers/login_page";
import {
  isPasskeyUseRemembered,
  rememberPasskeyUse,
} from "@/helpers/passkey_use";
import { createCodeChallenge } from "@/helpers/pkce";
import { buttonWithText } from "../components/login/helpers";
import { passkeyMethod, signInMethod } from "../fixtures/sign_in_methods";
import { user } from "../fixtures/user";

const mocks = vi.hoisted(() => ({
  api: { baseUrl: "", isRemoteConnection: { value: false } },
  apiDisconnect: vi.fn<MusicAssistantApi["disconnect"]>(),
  apiState: { value: "disconnected" as string },
  finishPasskeySignIn: vi.fn<MusicAssistantApi["finishPasskeySignIn"]>(),
  startPasskeySignIn: vi.fn<MusicAssistantApi["startPasskeySignIn"]>(),
  authenticateWithToken: vi.fn<MusicAssistantApi["authenticateWithToken"]>(),
  clearAuth: vi.fn(),
  clearGuestSession: vi.fn(),
  connectRemote: vi.fn(),
  currentRemoteId: { value: null as string | null },
  disconnectRemote: vi.fn(),
  endRejectedGuestSession: vi.fn(),
  exchangeAuthCode: vi.fn<MusicAssistantApi["exchangeAuthCode"]>(),
  getCurrentUserInfo: vi.fn<MusicAssistantApi["getCurrentUserInfo"]>(),
  getSignInOptions: vi.fn<MusicAssistantApi["getSignInOptions"]>(),
  getPersistentToken: vi.fn(),
  getToken: vi.fn(),
  getTokenFor: vi.fn(),
  getStoredRemoteId: vi.fn(),
  isDashboardViewer: vi.fn(),
  guestSessionKind: vi.fn(),
  isGuestSessionToken: vi.fn(),
  leaveGuestSession: vi.fn(),
  returnToFullApp: vi.fn(),
  routerReplace: vi.fn(),
  sendCommand: vi.fn(),
  serverInfo: {
    value: {
      homeassistant_addon: false,
      server_id: "server-id",
    } as {
      homeassistant_addon: boolean;
      server_id: string;
      name?: string;
      external_url?: string | null;
    } | null,
  },
  proxyEnsureReady: vi.fn(),
  setBaseUrl: vi.fn(),
  setToken: vi.fn(),
  startAuthorization: vi.fn<MusicAssistantApi["startAuthorization"]>(),
}));

vi.mock("@/plugins/api", async () => {
  // Login.vue watches api.state, so the mock has to carry a real ref:
  // assignments to a plain { value } would never reach the watcher.
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  mocks.apiState = ref(mocks.apiState.value);
  mocks.serverInfo = ref(mocks.serverInfo.value);
  return {
    ConnectionLostError: class ConnectionLostError extends Error {},
    ConnectionState: {
      AUTHENTICATED: "authenticated",
      AUTHENTICATING: "authenticating",
      AUTH_REQUIRED: "auth_required",
      CONNECTED: "connected",
      DISCONNECTED: "disconnected",
      FAILED: "failed",
      RECONNECTING: "reconnecting",
    },
    api: Object.assign(mocks.api, {
      authenticateWithToken: mocks.authenticateWithToken,
      finishPasskeySignIn: mocks.finishPasskeySignIn,
      startPasskeySignIn: mocks.startPasskeySignIn,
      disconnect: mocks.apiDisconnect,
      exchangeAuthCode: mocks.exchangeAuthCode,
      getCurrentUserInfo: mocks.getCurrentUserInfo,
      getSignInOptions: mocks.getSignInOptions,
      sendCommand: mocks.sendCommand,
      serverInfo: mocks.serverInfo,
      startAuthorization: mocks.startAuthorization,
      state: mocks.apiState,
    }),
  };
});

vi.mock("@/plugins/auth", () => ({
  authManager: {
    clearAuth: mocks.clearAuth,
    clearGuestSession: mocks.clearGuestSession,
    endRejectedGuestSession: mocks.endRejectedGuestSession,
    getPersistentToken: mocks.getPersistentToken,
    getToken: mocks.getToken,
    getTokenFor: mocks.getTokenFor,
    guestSessionKind: mocks.guestSessionKind,
    isGuestSessionToken: mocks.isGuestSessionToken,
    isDashboardViewer: mocks.isDashboardViewer,
    isGuestAccessSession: () =>
      sessionStorage.getItem("ma_guest_access_token") !== null,
    leaveGuestSession: mocks.leaveGuestSession,
    returnToFullApp: mocks.returnToFullApp,
    setBaseUrl: mocks.setBaseUrl,
    setToken: mocks.setToken,
  },
}));

vi.mock("@/plugins/remote", () => ({
  remoteConnectionManager: {
    connectRemote: mocks.connectRemote,
    currentRemoteId: mocks.currentRemoteId,
    disconnect: mocks.disconnectRemote,
    getStoredRemoteId: mocks.getStoredRemoteId,
  },
}));

vi.mock("@/plugins/remote/http-proxy", () => ({
  httpProxyBridge: { ensureReady: mocks.proxyEnsureReady },
}));

vi.mock("@/plugins/i18n", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/plugins/i18n")>();
  // the texts of a failed sign-in are the real ones
  const $t = (key: string) =>
    key.startsWith("login.sign_in_errors.") ? original.$t(key) : key;
  return { ...original, $t };
});

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({
    t: (
      _key: string,
      ...args: [string] | [Record<string, string | null>, string]
    ) => {
      if (args.length === 1) return args[0];
      const [named, fallback] = args;
      return fallback.replace(/{(\w+)}/g, (_match, name) => `${named[name]}`);
    },
  }),
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({
    replace: mocks.routerReplace,
  }),
}));

vi.mock("vue-qrcode-reader", () => ({
  QrcodeStream: { template: "<div />" },
}));

// a leaked Login keeps listening for sign-ins handed over by another tab
enableAutoUnmount(afterEach);

class WebSocketMock {
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onopen: (() => void) | null = null;

  constructor() {
    queueMicrotask(() => this.onopen?.());
  }

  close() {
    this.onclose?.();
  }
}

class StorageMock implements Storage {
  private readonly values = new Map<string, string>();

  get length() {
    return this.values.size;
  }

  clear() {
    this.values.clear();
  }

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

function mountLogin(attrs: Record<string, unknown> = {}): VueWrapper {
  return mount(Login, {
    attrs,
    global: {
      mocks: {
        $t: (_key: string, fallback: string) => fallback,
      },
    },
  });
}

function passwordError(wrapper: VueWrapper) {
  const error = wrapper.find('[data-slot="field-error"]');
  return error.exists() ? error.text() : undefined;
}

function signInError(wrapper: VueWrapper) {
  const alert = wrapper.find('[data-testid="sign-in-error"]');
  return alert.exists() ? alert.text() : undefined;
}

function setLocation(query: string, origin = "http://localhost:3000") {
  // setURL, as replaceState can not change the origin
  (
    window as unknown as { happyDOM: { setURL(url: string): void } }
  ).happyDOM.setURL(`${origin}/${query}`);
}

/** The keys of the started sign-ins that this tab keeps for their return. */
function pendingSignIns() {
  return Array.from({ length: sessionStorage.length }, (_, index) =>
    sessionStorage.key(index)!,
  ).filter((key) => key.startsWith("ma.external_login."));
}

function mockStandaloneFrontend() {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
    }),
  );
}

function mockHostedFrontend() {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({ server_id: "server-id" }),
    }),
  );
}

function mockSignInOptions(options: Partial<SignInOptions> = {}) {
  mocks.getSignInOptions.mockResolvedValue({
    methods: [],
    password_enabled: true,
    auto_launch_provider_id: null,
    passkey_rp_id: null,
    ...options,
  });
}

function mockSuccessfulGuest(username = "party_guest") {
  const guestUser = user({
    user_id: "guest-id",
    username,
    role: UserRole.GUEST,
  });
  mocks.sendCommand.mockImplementation((command: string) => {
    if (command === "auth/join_code/exchange") {
      return Promise.resolve({
        success: true,
        access_token: "guest-token",
        user: guestUser,
      });
    }
    return Promise.resolve([]);
  });
  mocks.authenticateWithToken.mockImplementation((token: string) =>
    Promise.resolve({
      user:
        token === "guest-token"
          ? guestUser
          : user({
              user_id: "regular-id",
              username: "regular-user",
              role: UserRole.ADMIN,
            }),
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("VITE_MA_SERVER_URL", "");
  vi.stubGlobal("localStorage", new StorageMock());
  vi.stubGlobal("sessionStorage", new StorageMock());
  setLocation("");
  vi.clearAllMocks();
  vi.useRealTimers();
  mocks.apiState.value = "disconnected";
  mockSignInOptions();
  mocks.routerReplace.mockResolvedValue(undefined);
  vi.stubGlobal("WebSocket", WebSocketMock);
  mocks.clearAuth.mockImplementation(() => {
    localStorage.removeItem("ma_access_token");
    sessionStorage.removeItem("ma_guest_access_token");
  });
  mocks.clearGuestSession.mockImplementation(() => {
    for (const key of [
      "ma_guest_access_token",
      "ma_guest_remote_id",
      "ma_guest_server_address",
      "ma_pending_join_code",
      "ma_pending_join_type",
    ]) {
      sessionStorage.removeItem(key);
    }
  });
  mocks.leaveGuestSession.mockImplementation(() => {
    mocks.clearGuestSession();
  });
  mocks.guestSessionKind.mockImplementation(() =>
    sessionStorage.getItem("ma_guest_access_token") ? "party" : null,
  );
  mocks.endRejectedGuestSession.mockImplementation(() => {
    const kind = mocks.guestSessionKind();
    if (!kind) return { outcome: "no-guest-session" };
    mocks.clearGuestSession();
    if (mocks.getToken()) {
      mocks.returnToFullApp();
      return { outcome: "own-session-restored" };
    }
    sessionStorage.setItem("ma_guest_session_ended", kind);
    return { outcome: "ended", kind };
  });
  mocks.getToken.mockImplementation(
    () =>
      sessionStorage.getItem("ma_guest_access_token") ||
      localStorage.getItem("ma_access_token"),
  );
  mocks.getTokenFor.mockImplementation(() => mocks.getToken());
  mocks.getPersistentToken.mockImplementation((connectionIdentity: string) =>
    localStorage.getItem("ma_access_token_connection") === connectionIdentity
      ? localStorage.getItem("ma_access_token")
      : null,
  );
  mocks.getCurrentUserInfo.mockResolvedValue(
    user({
      user_id: "ingress-user",
      username: "ingress-user",
      role: UserRole.ADMIN,
    }),
  );
  mocks.serverInfo.value = {
    homeassistant_addon: false,
    server_id: "server-id",
  };
  mocks.setToken.mockImplementation((token: string) => {
    sessionStorage.setItem("ma_guest_access_token", token);
  });
  mocks.isGuestSessionToken.mockReturnValue(true);
  mocks.getStoredRemoteId.mockReturnValue(null);
  mocks.isDashboardViewer.mockReturnValue(false);
  mocks.proxyEnsureReady.mockResolvedValue(undefined);
  mocks.currentRemoteId.value = null;
  mocks.connectRemote.mockImplementation((remoteId: string) => {
    mocks.currentRemoteId.value = remoteId;
    return Promise.resolve({ id: "transport" });
  });
  mockSuccessfulGuest();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("guest join login", () => {
  it.each(["party_guest", "music_quiz_guest"])(
    "joins a stored local server as %s from a standalone frontend",
    async (username) => {
      setLocation("?join=abcd1234");
      mockStandaloneFrontend();
      mockSuccessfulGuest(username);
      localStorage.setItem(
        "mass_server_address",
        "http://music-assistant.local:8095",
      );

      const wrapper = mountLogin();

      await flushPromises();
      expect(wrapper.emitted("authenticated")).toEqual([
        [
          {
            token: "guest-token",
            user: user({
              user_id: "guest-id",
              username,
              role: UserRole.GUEST,
            }),
          },
        ],
      ]);
      expect(wrapper.emitted("local-connect")).toEqual([
        ["http://music-assistant.local:8095"],
      ]);
      expect(mocks.sendCommand).toHaveBeenCalledWith(
        "auth/join_code/exchange",
        { code: "ABCD1234" },
      );
      expect(sessionStorage.getItem("ma_pending_join_code")).toBeNull();
      expect(sessionStorage.getItem("ma_guest_server_address")).toBe(
        "http://music-assistant.local:8095",
      );
      expect(localStorage.getItem("mass_server_address")).toBe(
        "http://music-assistant.local:8095",
      );
    },
  );

  it("keeps the join code while a standalone user selects a server", async () => {
    const regularRemoteId = "ZYXWVUTS9876598765ZYXWVUTS";
    setLocation("?join=abcd1234");
    mockStandaloneFrontend();
    localStorage.setItem("ma_access_token", "admin-token");
    localStorage.setItem(
      "ma_access_token_connection",
      "local:http://regular-server:8095",
    );
    mocks.getStoredRemoteId.mockReturnValue(regularRemoteId);

    const wrapper = mountLogin();
    await flushPromises();

    expect(sessionStorage.getItem("ma_pending_join_code")).toBe("abcd1234");
    expect(mocks.connectRemote).not.toHaveBeenCalled();
    localStorage.setItem("mass_server_address", "http://regular-server:8095");
    await wrapper.find("input").setValue("http://selected-server:8095");
    await wrapper.find("button").trigger("click");

    await flushPromises();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(wrapper.emitted("local-connect")).toEqual([
      ["http://selected-server:8095"],
    ]);
    expect(sessionStorage.getItem("ma_pending_join_code")).toBeNull();
    expect(sessionStorage.getItem("ma_guest_server_address")).toBe(
      "http://selected-server:8095",
    );
    expect(localStorage.getItem("mass_server_address")).toBe(
      "http://regular-server:8095",
    );
    expect(localStorage.getItem("ma_access_token")).toBe("admin-token");
    expect(mocks.authenticateWithToken).not.toHaveBeenCalledWith("admin-token");
  });

  it("recovers a pending local join after a service-worker reload", async () => {
    mockStandaloneFrontend();
    sessionStorage.setItem("ma_pending_join_code", "abcd1234");
    sessionStorage.setItem("ma_pending_join_type", "local");
    localStorage.setItem(
      "mass_server_address",
      "http://music-assistant.local:8095",
    );

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(mocks.sendCommand).toHaveBeenCalledWith("auth/join_code/exchange", {
      code: "ABCD1234",
    });
    expect(sessionStorage.getItem("ma_pending_join_code")).toBeNull();
  });

  it("uses a regular session when the local guest link targets its server", async () => {
    setLocation("?join=abcd1234");
    mockStandaloneFrontend();
    localStorage.setItem(
      "mass_server_address",
      "http://music-assistant.local:8095",
    );
    localStorage.setItem("ma_access_token", "admin-token");
    localStorage.setItem(
      "ma_access_token_connection",
      "local:http://music-assistant.local:8095",
    );

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")?.[0]?.[0]).toEqual({
      token: "admin-token",
      user: user({
        user_id: "regular-id",
        username: "regular-user",
        role: UserRole.ADMIN,
      }),
    });
    expect(mocks.clearAuth).not.toHaveBeenCalled();
    expect(localStorage.getItem("ma_access_token")).toBe("admin-token");
    expect(sessionStorage.getItem("ma_guest_access_token")).toBeNull();
    expect(mocks.authenticateWithToken).toHaveBeenCalledWith("admin-token");
    expect(mocks.sendCommand).not.toHaveBeenCalledWith(
      "auth/join_code/exchange",
      expect.anything(),
    );
    expect(window.location.hash).toBe("#/guest");
    expect(mocks.routerReplace).toHaveBeenCalledWith({ name: "guest" });
  });

  it("shows an error and clears pending auth after a failed exchange", async () => {
    setLocation("?join=expired1");
    mockStandaloneFrontend();
    localStorage.setItem(
      "mass_server_address",
      "http://music-assistant.local:8095",
    );
    localStorage.setItem("ma_access_token", "admin-token");
    localStorage.setItem(
      "ma_access_token_connection",
      "local:http://music-assistant.local:8095",
    );
    mocks.authenticateWithToken.mockRejectedValueOnce(
      new Error("Token belongs to another server"),
    );
    mocks.sendCommand.mockResolvedValue({
      success: false,
      error: "Invalid or expired join code",
    });

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Couldn't join the party");
    expect(wrapper.get("[data-slot='login-status-title']").text()).toBe(
      "Couldn't join the party",
    );
    expect(wrapper.text()).toContain("Invalid or expired join code");
    expect(wrapper.text()).not.toContain("Connection Failed");
    expect(sessionStorage.getItem("ma_pending_join_code")).toBeNull();
    expect(sessionStorage.getItem("ma_pending_join_type")).toBeNull();
    expect(sessionStorage.getItem("ma_guest_server_address")).toBeNull();
    expect(localStorage.getItem("ma_access_token")).toBe("admin-token");
    expect(sessionStorage.getItem("ma_guest_access_token")).toBeNull();
    expect(wrapper.emitted("authenticated")).toBeUndefined();
  });

  it("shows the server reason when the join code exchange is rate limited", async () => {
    setLocation("?join=abcd1234");
    mockStandaloneFrontend();
    localStorage.setItem(
      "mass_server_address",
      "http://music-assistant.local:8095",
    );
    mocks.sendCommand.mockResolvedValue({
      success: false,
      error: "Too many failed attempts. Please try again in 120 seconds.",
    });

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Couldn't join the party");
    expect(wrapper.get("[data-slot='login-status-title']").text()).toBe(
      "Couldn't join the party",
    );
    expect(wrapper.text()).toContain(
      "Too many failed attempts. Please try again in 120 seconds.",
    );
    expect(wrapper.text()).not.toContain("expired");
    expect(wrapper.text()).not.toContain("Connection Failed");
    expect(wrapper.emitted("authenticated")).toBeUndefined();
  });

  it("preserves same-origin hosted guest joining", async () => {
    setLocation("?join=abcd1234");
    mockHostedFrontend();

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(wrapper.emitted("local-connect")).toEqual([
      ["http://localhost:3000"],
    ]);
  });

  it("preserves remote ID guest joining", async () => {
    const remoteId = "ABCDEFGH1234512345ABCDEFGH";
    const regularRemoteId = "ZYXWVUTS9876598765ZYXWVUTS";
    setLocation(`?remote_id=${remoteId}&join=abcd1234`);
    localStorage.setItem("ma_access_token", "admin-token");
    localStorage.setItem("mass_remote_id", regularRemoteId);
    localStorage.setItem(
      "ma_access_token_connection",
      `remote:${regularRemoteId}`,
    );
    mocks.getStoredRemoteId.mockReturnValue(regularRemoteId);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(mocks.connectRemote).toHaveBeenCalledWith(remoteId, {
      remember: false,
    });
    expect(sessionStorage.getItem("ma_guest_remote_id")).toBe(remoteId);
    expect(localStorage.getItem("mass_remote_id")).toBe(regularRemoteId);
    expect(mocks.authenticateWithToken).not.toHaveBeenCalledWith("admin-token");
    expect(wrapper.emitted("connected")).toEqual([[{ id: "transport" }]]);
    expect(wrapper.emitted("local-connect")).toBeUndefined();
  });

  it("uses a regular session when a remote guest link targets its server", async () => {
    const remoteId = "ABCDEFGH1234512345ABCDEFGH";
    setLocation(`?remote_id=${remoteId}&join=abcd1234`);
    localStorage.setItem("ma_access_token", "admin-token");
    localStorage.setItem("mass_remote_id", remoteId);
    localStorage.setItem("ma_access_token_connection", `remote:${remoteId}`);
    mocks.getStoredRemoteId.mockReturnValue(remoteId);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")?.[0]?.[0]).toEqual({
      token: "admin-token",
      user: user({
        user_id: "regular-id",
        username: "regular-user",
        role: UserRole.ADMIN,
      }),
    });
    expect(mocks.authenticateWithToken).toHaveBeenCalledWith("admin-token");
    expect(mocks.sendCommand).not.toHaveBeenCalledWith(
      "auth/join_code/exchange",
      expect.anything(),
    );
    expect(window.location.hash).toBe("#/guest");
    expect(mocks.routerReplace).toHaveBeenCalledWith({ name: "guest" });
  });

  it("does not send a local-server token to a stale remote target", async () => {
    const remoteId = "ABCDEFGH1234512345ABCDEFGH";
    setLocation(`?remote_id=${remoteId}&join=abcd1234`);
    localStorage.setItem("ma_access_token", "admin-token");
    localStorage.setItem(
      "ma_access_token_connection",
      "local:http://music-assistant.local:8095",
    );
    localStorage.setItem("mass_remote_id", remoteId);
    mocks.getStoredRemoteId.mockReturnValue(remoteId);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")?.[0]?.[0]).toEqual({
      token: "guest-token",
      user: user({
        user_id: "guest-id",
        username: "party_guest",
        role: UserRole.GUEST,
      }),
    });
    expect(mocks.authenticateWithToken).not.toHaveBeenCalledWith("admin-token");
    expect(mocks.sendCommand).toHaveBeenCalledWith("auth/join_code/exchange", {
      code: "ABCD1234",
    });
  });

  it("keeps a remote join code after a transient connection failure", async () => {
    const remoteId = "ABCDEFGH1234512345ABCDEFGH";
    setLocation(`?remote_id=${remoteId}&join=abcd1234`);
    mocks.connectRemote.mockRejectedValueOnce(new Error("Network unavailable"));

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Network unavailable");
    expect(sessionStorage.getItem("ma_pending_join_code")).toBe("abcd1234");
    expect(sessionStorage.getItem("ma_pending_join_type")).toBe("remote");
    expect(sessionStorage.getItem("ma_guest_remote_id")).toBe(remoteId);
    expect(mocks.routerReplace).toHaveBeenCalledWith({ name: "guest" });
  });

  it("signs in as soon as server info arrives without advancing the clock", async () => {
    vi.useFakeTimers();
    setLocation("?remote=1");
    mocks.getStoredRemoteId.mockReturnValue("ABCDEFGH1234512345ABCDEFGH");
    mocks.getToken.mockReturnValue("stored-token");
    const info = mocks.serverInfo.value;
    mocks.serverInfo.value = null;
    mountLogin();
    await flushPromises();
    expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
    mocks.serverInfo.value = info;
    await flushPromises();
    expect(mocks.authenticateWithToken).toHaveBeenCalledWith("stored-token");
  });

  it("keeps a pending remote join through an API recovery timeout", async () => {
    const remoteId = "ABCDEFGH1234512345ABCDEFGH";
    setLocation("?remote=1");
    sessionStorage.setItem("ma_pending_join_code", "abcd1234");
    sessionStorage.setItem("ma_pending_join_type", "remote");
    sessionStorage.setItem("ma_guest_remote_id", remoteId);
    mocks.serverInfo.value = null;
    vi.useFakeTimers();

    const wrapper = mountLogin();
    await vi.advanceTimersByTimeAsync(15100);
    await flushPromises();

    expect(wrapper.text()).toContain("Connection failed");
    expect(sessionStorage.getItem("ma_pending_join_code")).toBe("abcd1234");
    expect(sessionStorage.getItem("ma_pending_join_type")).toBe("remote");
    expect(sessionStorage.getItem("ma_guest_remote_id")).toBe(remoteId);
  });

  it("keeps an ingress user signed in when opening a guest link", async () => {
    window.history.replaceState(
      {},
      "",
      "http://localhost:3000/hassio_ingress/server/?join=abcd1234#/guest",
    );
    mockHostedFrontend();
    mocks.serverInfo.value = {
      homeassistant_addon: true,
      server_id: "server-id",
    };

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")?.[0]?.[0]).toEqual({
      user: user({
        user_id: "ingress-user",
        username: "ingress-user",
        role: UserRole.ADMIN,
      }),
    });

    expect(mocks.getCurrentUserInfo).toHaveBeenCalledOnce();
    expect(mocks.sendCommand).not.toHaveBeenCalledWith(
      "auth/join_code/exchange",
      expect.anything(),
    );
  });

  it("restores regular connection data when a stored guest token expires", async () => {
    const guestRemoteId = "ABCDEFGH1234512345ABCDEFGH";
    const regularRemoteId = "ZYXWVUTS9876598765ZYXWVUTS";
    setLocation("?remote=1");
    sessionStorage.setItem("ma_guest_access_token", "expired-guest-token");
    sessionStorage.setItem("ma_guest_remote_id", guestRemoteId);
    localStorage.setItem("ma_access_token", "admin-token");
    localStorage.setItem("mass_remote_id", regularRemoteId);
    mocks.authenticateWithToken.mockRejectedValueOnce(new Error("expired"));

    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.returnToFullApp).toHaveBeenCalledOnce();
    await flushPromises();

    // The reload is already under way, so nothing should replace it with a
    // sign-in form the guest would see flash past.
    expect(wrapper.text()).not.toContain("Username");
    expect(mocks.clearGuestSession).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem("ma_guest_session_ended")).toBeNull();
    expect(mocks.connectRemote).toHaveBeenCalledWith(guestRemoteId, {
      remember: false,
    });
    expect(mocks.authenticateWithToken).toHaveBeenCalledOnce();
    expect(mocks.authenticateWithToken).toHaveBeenCalledWith(
      "expired-guest-token",
    );
    expect(mocks.clearAuth).not.toHaveBeenCalled();
    expect(localStorage.getItem("ma_access_token")).toBe("admin-token");
    expect(localStorage.getItem("mass_remote_id")).toBe(regularRemoteId);
  });
});

describe("dashboard viewer on the hosted app", () => {
  const remoteId = "ABCDEFGH1234512345ABCDEFGH";
  const localUrl = "http://192.168.1.10:8095";
  const hosted = "https://app.music-assistant.io/stable";
  let serverIds: number;
  let loadsImages: boolean;

  /** Answer or refuse each connection the way App.vue would. */
  function mountViewer(answers: {
    direct?: "connects" | Error | DOMException;
    remote?: "connects" | Error;
  }) {
    const reply = (answer?: "connects" | Error) => {
      if (answer === "connects") {
        mocks.serverInfo.value = {
          homeassistant_addon: false,
          server_id: `server-${++serverIds}`,
        };
      } else if (answer) {
        queueMicrotask(() =>
          (
            wrapper.vm as unknown as {
              handleConnectionError: (error: unknown) => void;
            }
          ).handleConnectionError(answer),
        );
      }
    };
    const wrapper = mountLogin({
      onLocalConnect: () => reply(answers.direct),
      onConnected: () => reply(answers.remote),
    });
    return wrapper;
  }

  function exchangedCodes() {
    return mocks.sendCommand.mock.calls.filter(
      ([command]) => command === "auth/join_code/exchange",
    );
  }

  beforeEach(() => {
    serverIds = 0;
    loadsImages = true;
    mocks.serverInfo.value = null;
    mocks.apiDisconnect.mockImplementation(() => {
      mocks.serverInfo.value = null;
    });
    mocks.isDashboardViewer.mockImplementation(
      () => sessionStorage.getItem("ma_guest_access_token") !== null,
    );
    mockSuccessfulGuest("dashboard_viewer");
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_url: string) {
          queueMicrotask(() =>
            loadsImages ? this.onload?.() : this.onerror?.(),
          );
        }
      },
    );
    vi.stubGlobal(
      "RTCPeerConnection",
      class {
        createDataChannel() {}
        createOffer = async () => ({});
        setLocalDescription = async () => {};
        close() {}
      },
    );
  });

  afterEach(() => {
    mocks.apiDisconnect.mockReset();
  });

  it("connects directly and remembers both ways for a reload", async () => {
    setLocation(
      `?remote_id=${remoteId}&local_url=${encodeURIComponent(localUrl)}&dashboard=code1234&path=%2Fnow-playing`,
      hosted,
    );

    const wrapper = mountViewer({ direct: "connects" });
    await flushPromises();

    expect(wrapper.emitted("local-connect")).toEqual([[localUrl]]);
    expect(mocks.connectRemote).not.toHaveBeenCalled();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(mocks.routerReplace).toHaveBeenCalledWith("/now-playing");
    expect(window.location.search).toBe("");
    expect(sessionStorage.getItem("ma_guest_server_address")).toBe(localUrl);
    expect(sessionStorage.getItem("ma_guest_remote_id")).toBe(remoteId);
  });

  it("waits for the service worker before the direct connection starts", async () => {
    let ready!: () => void;
    mocks.proxyEnsureReady.mockReturnValue(
      new Promise<void>((resolve) => (ready = resolve)),
    );
    setLocation(`?local_url=${localUrl}&dashboard=code1234`, hosted);

    const wrapper = mountViewer({ direct: "connects" });
    await flushPromises();
    expect(wrapper.emitted("local-connect")).toBeUndefined();

    ready();
    await flushPromises();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
  });

  it("falls through to Remote Access from a clean state when images are blocked", async () => {
    loadsImages = false;
    setLocation(
      `?remote_id=${remoteId}&local_url=${localUrl}&dashboard=code1234`,
      hosted,
    );

    const wrapper = mountViewer({ direct: "connects", remote: "connects" });
    await flushPromises();

    expect(mocks.setBaseUrl).toHaveBeenCalledWith("");
    expect(mocks.apiDisconnect.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.connectRemote.mock.invocationCallOrder[0],
    );
    expect(mocks.apiDisconnect).toHaveBeenCalledOnce();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(exchangedCodes()).toHaveLength(1);
  });

  it("shows what to do and why each way failed", async () => {
    setLocation(
      `?remote_id=${remoteId}&local_url=${localUrl}&dashboard=code1234`,
      hosted,
    );

    const wrapper = mountViewer({
      direct: new DOMException("insecure", "SecurityError"),
      remote: new Error("Remote server not found"),
    });
    await flushPromises();

    expect(wrapper.text()).toContain(
      "This display can't reach Music Assistant",
    );
    expect(wrapper.text()).toContain("starts with https://");
    expect(wrapper.text()).not.toContain("Turn on Remote Access");
    expect(wrapper.findAll("li").map((line) => line.text())).toEqual([
      "Direct connection: blocked by this display",
      "Remote Access: could not connect to your server",
    ]);
    expect(mocks.disconnectRemote).toHaveBeenCalledOnce();
    expect(exchangedCodes()).toHaveLength(0);
  });

  it("suggests Remote Access when it isn't set up", async () => {
    setLocation(`?local_url=${localUrl}&dashboard=code1234`, hosted);

    const wrapper = mountViewer({ direct: new Error("WebSocket error") });
    await flushPromises();

    expect(wrapper.text()).toContain("Turn on Remote Access");
    expect(wrapper.findAll("li").map((line) => line.text())).toEqual([
      `Direct connection: no answer from ${localUrl}`,
      "Remote Access: not set up",
    ]);
  });

  it("does not try another way with a code the server refused", async () => {
    mocks.sendCommand.mockResolvedValue({ success: false, error: "expired" });
    setLocation(
      `?remote_id=${remoteId}&local_url=${localUrl}&dashboard=code1234`,
      hosted,
    );

    const wrapper = mountViewer({ direct: "connects", remote: "connects" });
    await flushPromises();

    expect(exchangedCodes()).toHaveLength(1);
    expect(mocks.connectRemote).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Connection failed");
    expect(wrapper.find("li").exists()).toBe(false);
    expect(sessionStorage.getItem("ma_guest_server_address")).toBeNull();
  });

  it("stops when the user cancels", async () => {
    setLocation(
      `?remote_id=${remoteId}&local_url=${localUrl}&dashboard=code1234`,
      hosted,
    );
    vi.useFakeTimers();
    const wrapper = mountViewer({});
    await vi.advanceTimersByTimeAsync(1000);

    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Cancel")!
      .trigger("click");
    await vi.advanceTimersByTimeAsync(5000);

    expect(mocks.connectRemote).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("remotely");
  });

  it("uses Remote Access alone for a URL without a local address", async () => {
    setLocation(`?remote_id=${remoteId}&dashboard=code1234`, hosted);

    const wrapper = mountViewer({ remote: "connects" });
    await flushPromises();

    expect(wrapper.emitted("local-connect")).toBeUndefined();
    expect(mocks.connectRemote).toHaveBeenCalledWith(remoteId, {
      remember: false,
    });
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(wrapper.text()).not.toContain("New server on this device");
    expect(sessionStorage.getItem("ma_guest_remote_id")).toBeNull();
  });

  it("keeps the same-origin way on a page the server itself serves", async () => {
    setLocation("?dashboard=code1234&path=%2Fparty", localUrl);
    mockHostedFrontend();

    const wrapper = mountViewer({ direct: "connects" });
    await flushPromises();

    expect(wrapper.emitted("local-connect")).toEqual([[localUrl]]);
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(mocks.proxyEnsureReady).not.toHaveBeenCalled();
  });

  describe("after a reload", () => {
    beforeEach(() => {
      sessionStorage.setItem("ma_guest_access_token", "guest-token");
      sessionStorage.setItem("ma_guest_server_address", localUrl);
      setLocation("", hosted);
    });

    it("comes back over the direct connection", async () => {
      const wrapper = mountViewer({ direct: "connects" });
      await flushPromises();

      expect(wrapper.emitted("local-connect")).toEqual([[localUrl]]);
      expect(mocks.authenticateWithToken).toHaveBeenCalledWith("guest-token");
      expect(wrapper.emitted("authenticated")).toHaveLength(1);
      expect(exchangedCodes()).toHaveLength(0);
    });

    it("falls back to Remote Access when the address stopped working", async () => {
      sessionStorage.setItem("ma_guest_remote_id", remoteId);

      const wrapper = mountViewer({
        direct: new Error("WebSocket error"),
        remote: "connects",
      });
      await flushPromises();

      expect(mocks.connectRemote).toHaveBeenCalledWith(remoteId, {
        remember: false,
      });
      expect(wrapper.emitted("authenticated")).toHaveLength(1);
    });
  });
});

describe("ended guest session", () => {
  const stubExpiredGuestToken = (kind = "party") => {
    setLocation("");
    mockStandaloneFrontend();
    localStorage.setItem(
      "mass_server_address",
      "http://music-assistant.local:8095",
    );
    sessionStorage.setItem("ma_guest_access_token", "expired-guest-token");
    sessionStorage.setItem(
      "ma_guest_server_address",
      "http://music-assistant.local:8095",
    );
    mocks.guestSessionKind.mockReturnValue(kind);
    mocks.authenticateWithToken.mockRejectedValue(new Error("expired"));
  };

  it("explains an ended party session instead of asking for credentials", async () => {
    stubExpiredGuestToken();

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Your party session has ended");
    expect(wrapper.text()).toContain(
      "Ask the host to share the party link or QR code again to rejoin.",
    );
    expect(wrapper.text()).toContain("Scan QR Code");
    expect(wrapper.text()).not.toContain("Username");
    expect(sessionStorage.getItem("ma_guest_session_ended")).toBe("party");
    expect(mocks.clearGuestSession).toHaveBeenCalledOnce();
    expect(mocks.returnToFullApp).not.toHaveBeenCalled();
    expect(mocks.clearAuth).not.toHaveBeenCalled();
  });

  it("uses the quiz wording for an ended quiz session", async () => {
    stubExpiredGuestToken("music_quiz");

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Your quiz session has ended");
    expect(sessionStorage.getItem("ma_guest_session_ended")).toBe("music_quiz");
  });

  it("keeps explaining an ended session after a reload", async () => {
    setLocation("");
    mockStandaloneFrontend();
    sessionStorage.setItem("ma_guest_session_ended", "party");

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Your party session has ended");
    expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
    expect(mocks.connectRemote).not.toHaveBeenCalled();
  });

  it("drops the ended marker when the guest scans a fresh join code", async () => {
    setLocation("?join=abcd1234");
    mockStandaloneFrontend();
    sessionStorage.setItem("ma_guest_session_ended", "party");
    localStorage.setItem(
      "mass_server_address",
      "http://music-assistant.local:8095",
    );

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")).toBeTruthy();
    expect(sessionStorage.getItem("ma_guest_session_ended")).toBeNull();
    expect(mocks.sendCommand).toHaveBeenCalledWith("auth/join_code/exchange", {
      code: "ABCD1234",
    });
  });

  it("hands the tab back to the full app when the guest leaves", async () => {
    stubExpiredGuestToken();

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Your party session has ended");
    const leaveButton = wrapper
      .findAll("button")
      .find((button) => button.text() === "Continue to Music Assistant");
    await leaveButton!.trigger("click");

    expect(sessionStorage.getItem("ma_guest_session_ended")).toBeNull();
    expect(mocks.returnToFullApp).toHaveBeenCalledOnce();
  });
});

describe("ingress login", () => {
  it("uses ingress authentication for a Home Assistant add-on", async () => {
    setLocation("hassio_ingress/server/");
    mockHostedFrontend();
    mocks.serverInfo.value = {
      homeassistant_addon: true,
      server_id: "server-id",
    };

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")?.[0]?.[0]).toEqual({
      user: user({
        role: UserRole.ADMIN,
        user_id: "ingress-user",
        username: "ingress-user",
      }),
    });
    expect(mocks.getCurrentUserInfo).toHaveBeenCalledOnce();
    expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
  });

  it("uses stored authentication for a standalone server behind ingress", async () => {
    setLocation("hassio_ingress/server/");
    mockHostedFrontend();
    localStorage.setItem("ma_access_token", "admin-token");

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")?.[0]?.[0]).toEqual({
      token: "admin-token",
      user: user({
        role: UserRole.ADMIN,
        user_id: "regular-id",
        username: "regular-user",
      }),
    });
    expect(mocks.authenticateWithToken).toHaveBeenCalledWith("admin-token");
    expect(mocks.getCurrentUserInfo).not.toHaveBeenCalled();
  });

  it("shows the normal login for a standalone server behind ingress", async () => {
    setLocation("hassio_ingress/server/");
    mockHostedFrontend();

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Username");
    expect(mocks.getCurrentUserInfo).not.toHaveBeenCalled();
  });
});

describe("connection state changes", () => {
  it("shows the reconnecting screen when the connection drops", async () => {
    mockStandaloneFrontend();
    const wrapper = mountLogin();
    await flushPromises();

    mocks.apiState.value = "reconnecting";

    await flushPromises();
    expect(wrapper.text()).toContain("Reconnecting");
    wrapper.unmount();
  });

  it("returns to the server picker when a reconnect fails", async () => {
    mockStandaloneFrontend();
    const wrapper = mountLogin();
    await flushPromises();
    mocks.apiState.value = "reconnecting";
    await flushPromises();
    expect(wrapper.text()).toContain("Reconnecting");

    mocks.apiState.value = "disconnected";

    await flushPromises();
    expect(wrapper.text()).not.toContain("Reconnecting");
    expect(wrapper.text()).toContain("Connect");
    wrapper.unmount();
  });

  it("does not call the first Home Assistant connection a reconnect", async () => {
    setLocation("hassio_ingress/server/");
    mockHostedFrontend();
    mocks.serverInfo.value = {
      homeassistant_addon: true,
      server_id: "server-id",
    };
    mocks.getCurrentUserInfo.mockReturnValue(new Promise(() => {}));
    const wrapper = mountLogin();
    await flushPromises();

    mocks.apiState.value = "connected";

    await flushPromises();
    expect(wrapper.text()).toContain("Authenticating...");
    expect(wrapper.text()).not.toContain("Reconnecting");
    wrapper.unmount();
  });

  it("shows the reconnecting screen when mounted into a live connection", async () => {
    mockStandaloneFrontend();
    mocks.apiState.value = "connected";

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Reconnecting");
    wrapper.unmount();
  });

  it("keeps explaining an ended guest session while the connection churns", async () => {
    mockStandaloneFrontend();
    sessionStorage.setItem("ma_guest_session_ended", "party");
    const wrapper = mountLogin();
    await flushPromises();
    expect(wrapper.text()).toContain("Your party session has ended");

    mocks.apiState.value = "reconnecting";
    await flushPromises();

    expect(wrapper.text()).toContain("Your party session has ended");
    expect(wrapper.text()).not.toContain("Reconnecting");
    wrapper.unmount();
  });
});

describe("Home Assistant sign in", () => {
  const remoteId = "ABCDEFGH1234512345ABCDEFGH";

  beforeEach(() => {
    rememberKnownServer(remoteId);
    mockSignInOptions({
      methods: [
        signInMethod({
          provider_id: "homeassistant",
          supports_remote_app: false,
        }),
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.name = "";
  });

  it("hides the button for a remote connection without an External URL", async () => {
    setLocation(`?remote=1&remote_id=${remoteId}`);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Username");
    expect(wrapper.text()).not.toContain("Sign in with Home Assistant");
  });

  it("shows the button for a remote connection with an External URL", async () => {
    setLocation(`?remote=1&remote_id=${remoteId}`);
    mocks.serverInfo.value = {
      homeassistant_addon: false,
      server_id: "server-id",
      external_url: "https://music.example.com",
    };

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Sign in with Home Assistant");
  });

  it("shows the button for a local connection without an External URL", async () => {
    mockStandaloneFrontend();
    const wrapper = mountLogin();
    await flushPromises();

    await wrapper.find("input").setValue("http://music-assistant.local:8095");
    await wrapper.find("button").trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("Sign in with Home Assistant");
  });

  it("redirects a framed app as Home Assistant's main window", async () => {
    const authorizationUrl = "https://ha.example.com/auth/authorize?state=x";
    vi.spyOn(window, "top", "get").mockReturnValue({} as Window);
    let nameAtRedirect: string | undefined;
    const replaceLocation = vi
      .spyOn(window.location, "replace")
      .mockImplementation(() => {
        nameAtRedirect = window.name;
      });
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: authorizationUrl,
    });
    mockStandaloneFrontend();
    const wrapper = mountLogin();
    await flushPromises();
    await wrapper.find("input").setValue("http://music-assistant.local:8095");
    await wrapper.find("button").trigger("click");
    await flushPromises();

    await wrapper
      .findAll("button")
      .find((b) => b.text().includes("Sign in with Home Assistant"))!
      .trigger("click");
    await flushPromises();

    expect(replaceLocation).toHaveBeenCalledWith(authorizationUrl);
    expect(nameAtRedirect).toBe(HA_MAIN_WINDOW_NAME);
  });
});

describe("the sign-in method buttons", () => {
  const remoteId = "ABCDEFGH1234512345ABCDEFGH";
  const builtin = signInMethod({
    provider_id: "builtin",
    provider_type: "builtin",
    requires_redirect: false,
  });
  const homeAssistant = signInMethod({
    provider_id: "homeassistant",
    provider_type: "homeassistant",
  });
  const pocketId = signInMethod({
    provider_id: "oidc--abc123",
    name: "Pocket ID",
  });

  function mockMethods(...methods: SignInMethod[]) {
    mockSignInOptions({ methods });
  }

  async function mountDirect() {
    mockStandaloneFrontend();
    const wrapper = mountLogin();
    await flushPromises();
    await wrapper.find("input").setValue("http://music-assistant.local:8095");
    await wrapper.find("button").trigger("click");
    await flushPromises();
    return wrapper;
  }

  function methodButtons(wrapper: VueWrapper) {
    return wrapper.findAllComponents(SignInMethodButton);
  }

  function labels(wrapper: VueWrapper) {
    return methodButtons(wrapper).map((button) => button.text());
  }

  function passwordButton(wrapper: VueWrapper) {
    return wrapper.findAll("button").find((b) => b.text() === "Sign In")!;
  }

  function passwordLoading(wrapper: VueWrapper) {
    return passwordButton(wrapper).attributes("aria-busy") ?? "false";
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a button per method in the server's order", async () => {
    mockMethods(builtin, pocketId, homeAssistant);

    const wrapper = await mountDirect();

    expect(labels(wrapper)).toEqual([
      "Sign in with Pocket ID",
      "Sign in with Home Assistant",
    ]);
    const [other, ha] = methodButtons(wrapper);
    expect(other.find("svg").exists()).toBe(true);
    expect(other.find("img").exists()).toBe(false);
    expect(ha.find("img").exists()).toBe(true);
  });

  it("shows only Home Assistant when the server offers no other method", async () => {
    mockMethods(builtin, homeAssistant);

    const wrapper = await mountDirect();

    expect(labels(wrapper)).toEqual(["Sign in with Home Assistant"]);
  });

  it("shows no button when the server only has passwords", async () => {
    mockMethods(builtin);

    const wrapper = await mountDirect();

    expect(wrapper.text()).toContain("Username");
    expect(labels(wrapper)).toEqual([]);
  });

  it("offers the methods that can return to the remote app over Remote Access", async () => {
    rememberKnownServer(remoteId);
    mockMethods(
      pocketId,
      {
        ...pocketId,
        provider_id: "oidc--home",
        name: "Home ID",
        supports_remote_app: false,
      },
      homeAssistant,
    );
    setLocation(`?remote_id=${remoteId}`, "https://app.music-assistant.io");

    const wrapper = mountLogin();

    await flushPromises();
    expect(labels(wrapper)).toEqual([
      "Sign in with Pocket ID",
      "Sign in with Home Assistant",
    ]);
  });

  it("offers every method for a standalone server behind ingress", async () => {
    mockMethods(pocketId, homeAssistant);
    setLocation("hassio_ingress/server/");
    mockHostedFrontend();

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Username");
    expect(labels(wrapper)).toEqual([
      "Sign in with Pocket ID",
      "Sign in with Home Assistant",
    ]);
  });

  it("shows the spinner on the pressed button only", async () => {
    mockMethods(homeAssistant, pocketId);
    mocks.startAuthorization.mockReturnValue(new Promise(() => {}));
    const wrapper = await mountDirect();
    const [ha, other] = methodButtons(wrapper);

    await other.trigger("click");

    expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
      "oidc--abc123",
      window.location.href,
      { code_challenge: expect.any(String), redirect_target: "server" },
    );
    expect(other.attributes("aria-busy")).toBe("true");
    expect(other.find("[role=status]").exists()).toBe(true);
    expect(ha.attributes("aria-busy")).toBeUndefined();
    expect(ha.find("[role=status]").exists()).toBe(false);
    expect(ha.attributes("disabled")).toBeDefined();
    expect(passwordLoading(wrapper)).toBe("false");
    expect(passwordButton(wrapper).attributes("disabled")).toBeDefined();
  });

  it("keeps the spinner on the password button for a password sign-in", async () => {
    mockMethods(homeAssistant);
    const wrapper = await mountDirect();
    await wrapper
      .find('input[placeholder="Enter your username"]')
      .setValue("marcel");
    await wrapper
      .find('input[placeholder="Enter your password"]')
      .setValue("secret");

    await passwordButton(wrapper).trigger("click");

    const [ha] = methodButtons(wrapper);
    expect(passwordLoading(wrapper)).toBe("true");
    expect(ha.attributes("disabled")).toBeDefined();
    expect(ha.attributes("aria-busy")).toBeUndefined();
  });

  it("shows why an address was refused and enables the buttons again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const replaceLocation = vi
      .spyOn(window.location, "replace")
      .mockImplementation(() => {});
    mockMethods(homeAssistant, pocketId);
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: "javascript:alert(1)",
    });
    const wrapper = await mountDirect();

    await methodButtons(wrapper)[1].trigger("click");
    await vi.waitFor(() => expect(mocks.startAuthorization).toHaveBeenCalled());
    await flushPromises();

    expect(replaceLocation).not.toHaveBeenCalled();
    expect(signInError(wrapper)).toBe("Invalid response from server");
    expect(passwordError(wrapper)).toBeUndefined();
    for (const button of methodButtons(wrapper)) {
      expect(button.attributes("disabled")).toBeUndefined();
      expect(button.attributes("aria-busy")).toBeUndefined();
    }
  });
});

describe("signing in with a passkey", () => {
  const HOST = "music.example.com";
  const remoteId = "ABCDEFGH1234512345ABCDEFGH";
  const pocketId = signInMethod({ name: "Pocket ID" });
  const redirecting = { ...passkeyMethod, requires_redirect: true };
  const getCredential = vi.fn();
  const buffer = (...bytes: number[]) => Uint8Array.from(bytes).buffer;

  async function mountServerPage(method = passkeyMethod) {
    mockSignInOptions({
      methods: [method, pocketId],
      passkey_rp_id: HOST,
    });
    mockHostedFrontend();
    const wrapper = mountLogin();
    await flushPromises();
    return wrapper;
  }

  const buttons = (wrapper: VueWrapper) =>
    wrapper.findAllComponents(SignInMethodButton);
  const labels = (wrapper: VueWrapper) =>
    buttons(wrapper).map((button) => button.text());

  async function pressPasskey(wrapper: VueWrapper) {
    await buttonWithText(wrapper, "Sign in with a passkey")!.trigger("click");
    await flushPromises();
  }

  function expectReady(wrapper: VueWrapper) {
    for (const button of buttons(wrapper)) {
      expect(button.attributes("disabled")).toBeUndefined();
      expect(button.attributes("aria-busy")).toBeUndefined();
    }
  }

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    setLocation("", `https://${HOST}`);
    mocks.api.baseUrl = `https://${HOST}`;
    mocks.api.isRemoteConnection.value = false;
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("PublicKeyCredential", class {});
    Object.defineProperty(navigator, "credentials", {
      configurable: true,
      value: { get: getCredential },
    });
    getCredential.mockResolvedValue({
      id: "AQ",
      rawId: buffer(1),
      type: "public-key",
      response: {
        clientDataJSON: buffer(2),
        authenticatorData: buffer(3),
        signature: buffer(4),
        userHandle: buffer(5),
      },
      getClientExtensionResults: () => ({}),
    });
    mocks.startPasskeySignIn.mockResolvedValue({
      challenge_id: "challenge-1",
      options: { challenge: "AQ", rpId: HOST },
    });
  });

  afterEach(() => {
    // uncovers the browser's own again
    Reflect.deleteProperty(navigator, "credentials");
    mocks.api.baseUrl = "";
    mocks.api.isRemoteConnection.value = false;
    mocks.currentRemoteId.value = null;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("offers it first, with an icon of its own", async () => {
    const wrapper = await mountServerPage();

    expect(labels(wrapper)).toEqual([
      "Sign in with a passkey",
      "Sign in with Pocket ID",
    ]);
    expect(buttons(wrapper)[0].find(".lucide-fingerprint").exists()).toBe(true);
    expect(getCredential).not.toHaveBeenCalled();
  });

  it("signs in on the page itself, also when the server offers a redirect", async () => {
    const person = user({ user_id: "person" });
    mocks.finishPasskeySignIn.mockResolvedValue({
      success: true,
      access_token: "the-token",
    });
    mocks.authenticateWithToken.mockResolvedValue({ user: person });
    setLocation("?user_code=RB4CSU66", `https://${HOST}`);
    const wrapper = await mountServerPage(redirecting);

    await pressPasskey(wrapper);

    expect(mocks.startAuthorization).not.toHaveBeenCalled();
    expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
      "the-token",
    );
    expect(wrapper.emitted("authenticated")).toEqual([
      [{ token: "the-token", user: person }],
    ]);
    // the code of a device is for the app
    expect(window.location.search).toBe("?user_code=RB4CSU66");
  });

  it("shows progress while the prompt is open and nothing once it is closed", async () => {
    let closePrompt!: () => void;
    getCredential.mockReturnValue(
      new Promise((_resolve, reject) => {
        closePrompt = () => reject(new DOMException("", "NotAllowedError"));
      }),
    );
    const wrapper = await mountServerPage();

    await pressPasskey(wrapper);
    const [passkey, other] = buttons(wrapper);
    expect(passkey.attributes("aria-busy")).toBe("true");
    expect(other.attributes("disabled")).toBeDefined();
    expect(other.attributes("aria-busy")).toBeUndefined();

    closePrompt();
    await flushPromises();
    expectReady(wrapper);
    expect(signInError(wrapper)).toBeUndefined();
    expect(mocks.finishPasskeySignIn).not.toHaveBeenCalled();
  });

  it("shows why the server refused the passkey", async () => {
    mocks.finishPasskeySignIn.mockResolvedValue({
      success: false,
      error: "Refused",
      translation_key: "passkey_sign_in_failed",
    });
    const wrapper = await mountServerPage();

    await pressPasskey(wrapper);

    expect(signInError(wrapper)).toContain("Choose another one");
    expect(wrapper.emitted("authenticated")).toBeUndefined();
    expectReady(wrapper);
  });

  it("puts a failure of the browser in plain words", async () => {
    getCredential.mockRejectedValue(new DOMException("Jargon", "UnknownError"));
    const wrapper = await mountServerPage();

    await pressPasskey(wrapper);

    expect(signInError(wrapper)).toBe(
      "Couldn't start the sign-in. Please try again.",
    );
    expectReady(wrapper);
  });

  describe("picked at the username field", () => {
    const requests = () =>
      getCredential.mock.calls.map(([options]) => ({
        mediation: options.mediation,
        aborted: options.signal?.aborted,
      }));
    const pending = { mediation: "conditional", aborted: false };
    const aborted = { mediation: "conditional", aborted: true };
    const prompt = { mediation: undefined, aborted: undefined };
    let pick: (credential: unknown) => void;
    let picked: unknown;

    beforeEach(async () => {
      picked = await getCredential();
      getCredential.mockReset();
      getCredential.mockImplementation(
        ({ signal }: CredentialRequestOptions) =>
          new Promise((resolve, reject) => {
            pick = resolve;
            signal?.addEventListener("abort", () => reject(signal.reason));
          }),
      );
      vi.stubGlobal(
        "PublicKeyCredential",
        class {
          static isConditionalMediationAvailable = async () => true;
        },
      );
    });

    it("signs in like the button does", async () => {
      const person = user({ user_id: "person" });
      mocks.finishPasskeySignIn.mockResolvedValue({
        success: true,
        access_token: "the-token",
      });
      mocks.authenticateWithToken.mockResolvedValue({ user: person });
      const wrapper = await mountServerPage();
      expect(requests()).toEqual([pending]);
      expectReady(wrapper);

      pick(picked);
      await flushPromises();

      expect(mocks.finishPasskeySignIn).toHaveBeenCalledExactlyOnceWith(
        "challenge-1",
        expect.objectContaining({ id: "AQ" }),
      );
      expect(wrapper.emitted("authenticated")).toEqual([
        [{ token: "the-token", user: person }],
      ]);
      expect(getCredential).toHaveBeenCalledOnce();
    });

    it("shows why the server refused it and offers them again", async () => {
      mocks.finishPasskeySignIn.mockResolvedValue({
        success: false,
        error: "Refused",
        translation_key: "passkey_sign_in_failed",
      });
      const wrapper = await mountServerPage();

      pick(picked);
      await flushPromises();

      expect(signInError(wrapper)).toContain("Choose another one");
      expectReady(wrapper);
      expect(requests().at(-1)).toEqual(pending);
      expect(getCredential).toHaveBeenCalledTimes(2);
    });

    it("makes way for the prompt of the button, without an error", async () => {
      const wrapper = await mountServerPage();
      let abortedAtPress: boolean | undefined;
      const { signal } = getCredential.mock.calls[0][0];
      mocks.startPasskeySignIn.mockImplementationOnce(async () => {
        abortedAtPress = signal.aborted;
        return {
          challenge_id: "challenge-2",
          options: { challenge: "AQ", rpId: HOST },
        };
      });

      await pressPasskey(wrapper);

      expect(abortedAtPress).toBe(true);
      expect(requests()).toEqual([aborted, prompt]);
      expect(signInError(wrapper)).toBeUndefined();
      expect(buttons(wrapper)[0].attributes("aria-busy")).toBe("true");
    });

    it("stops for a password sign-in and starts again when that is refused", async () => {
      const wrapper = await mountServerPage();
      await wrapper
        .find('input[autocomplete~="username"]')
        .setValue("regular-user");
      const password = wrapper.find('input[type="password"]');
      await password.setValue("wrong");

      await password.trigger("keyup.enter");
      expect(wrapper.emitted("authenticated")).toHaveLength(1);
      await flushPromises();
      expect(requests()).toEqual([aborted]);
      expect(signInError(wrapper)).toBeUndefined();

      (
        wrapper.vm as unknown as {
          handleAuthenticationError: (error: unknown) => void;
        }
      ).handleAuthenticationError(new Error("Wrong"));
      await flushPromises();
      expect(requests()).toEqual([aborted, pending]);
    });

    it("stops for another sign-in method", async () => {
      mocks.startAuthorization.mockReturnValue(new Promise(() => {}));
      const wrapper = await mountServerPage();

      await buttons(wrapper)[1].trigger("click");
      await flushPromises();

      expect(requests()).toEqual([aborted]);
    });

    it("stops when the page goes away", async () => {
      const wrapper = await mountServerPage();

      wrapper.unmount();

      expect(requests()).toEqual([aborted]);
    });

    it.each([
      ["passkeys only work on another address", "https://music.lan"],
      ["another server is connected", `https://${HOST}`],
    ])("is not offered when %s", async (_when, origin) => {
      setLocation("", origin);
      mocks.api.baseUrl = "https://music.lan";

      await mountServerPage(redirecting);

      expect(mocks.startPasskeySignIn).not.toHaveBeenCalled();
    });

    it("is not offered without a passkey to sign in with", async () => {
      await mountServerPage(signInMethod({ provider_id: "other" }));

      expect(mocks.startPasskeySignIn).not.toHaveBeenCalled();
    });

    it("is not offered without the username field", async () => {
      mockSignInOptions({
        methods: [passkeyMethod],
        passkey_rp_id: HOST,
        password_enabled: false,
      });
      mockHostedFrontend();
      const wrapper = mountLogin();
      await flushPromises();

      expect(buttons(wrapper)).toHaveLength(1);
      expect(mocks.startPasskeySignIn).not.toHaveBeenCalled();
    });
  });

  describe("with a prompt that opens by itself", () => {
    const requests = () =>
      getCredential.mock.calls.map(([options]) => options.mediation);
    const isConditionalMediationAvailable = vi.fn();
    let credential: unknown;
    let answerPrompt: PromiseWithResolvers<unknown>;

    async function openRemotePage() {
      const app = "app.music-assistant.io";
      setLocation(`?remote_id=${remoteId}`, `https://${app}`);
      mocks.api.isRemoteConnection.value = true;
      mocks.currentRemoteId.value = remoteId;
      mocks.api.baseUrl = "";
      mockSignInOptions({ methods: [passkeyMethod], passkey_rp_id: app });
      const wrapper = mountLogin();
      await flushPromises();
      return wrapper;
    }

    beforeEach(async () => {
      rememberPasskeyUse("server-id");
      credential = await getCredential();
      answerPrompt = Promise.withResolvers();
      getCredential.mockReset();
      getCredential.mockImplementation(
        ({ mediation }: CredentialRequestOptions) =>
          mediation ? new Promise(() => {}) : answerPrompt.promise,
      );
      isConditionalMediationAvailable.mockReset().mockResolvedValue(true);
      vi.stubGlobal(
        "PublicKeyCredential",
        class {
          static readonly isConditionalMediationAvailable =
            isConditionalMediationAvailable;
        },
      );
      mocks.authenticateWithToken.mockResolvedValue({ user: user() });
    });

    it("signs in, without asking at the username field first", async () => {
      mocks.finishPasskeySignIn.mockResolvedValue({
        success: true,
        access_token: "the-token",
      });
      const wrapper = await mountServerPage();
      expect(requests()).toEqual([undefined]);
      expect(isConditionalMediationAvailable).not.toHaveBeenCalled();
      expect(buttons(wrapper)[0].attributes("aria-busy")).toBe("true");

      answerPrompt.resolve(credential);
      await flushPromises();

      expect(wrapper.emitted("authenticated")).toEqual([
        [{ token: "the-token", user: user() }],
      ]);
      expect(getCredential).toHaveBeenCalledOnce();
      expect(isPasskeyUseRemembered("server-id")).toBe(true);
    });

    it("asks before the username field does when the stored session is refused", async () => {
      mocks.getToken.mockReturnValue("stored-token");
      // as api shows a refused token in its state
      mocks.authenticateWithToken.mockImplementationOnce(async () => {
        mocks.apiState.value = "authenticating";
        await Promise.resolve();
        mocks.apiState.value = "auth_required";
        throw new Error("expired");
      });
      await mountServerPage();

      expect(requests()).toEqual([undefined]);
      expect(isConditionalMediationAvailable).not.toHaveBeenCalled();
      expect(mocks.startPasskeySignIn).toHaveBeenCalledOnce();
    });

    it("shows the normal page once it is closed, and opens once per tab", async () => {
      const wrapper = await mountServerPage();

      answerPrompt.reject(new DOMException("", "NotAllowedError"));
      await flushPromises();

      expect(labels(wrapper)).toContain("Sign in with a passkey");
      expect(
        wrapper.find('input[autocomplete~="username"]').attributes("disabled"),
      ).toBeUndefined();
      expectReady(wrapper);
      expect(signInError(wrapper)).toBeUndefined();
      expect(requests()).toEqual([undefined, "conditional"]);
      expect(isPasskeyUseRemembered("server-id")).toBe(true);

      wrapper.unmount();
      await mountServerPage();
      expect(requests().slice(2)).toEqual(["conditional"]);
    });

    it("does not come back for a passkey the server refused", async () => {
      mocks.finishPasskeySignIn.mockResolvedValue({
        success: false,
        error: "Refused",
        translation_key: "passkey_sign_in_failed",
      });
      const wrapper = await mountServerPage();

      answerPrompt.resolve(credential);
      await flushPromises();

      expect(signInError(wrapper)).toContain("Choose another one");
      expect(isPasskeyUseRemembered("server-id")).toBe(false);
    });

    it("is for a browser that signed in with a passkey before", async () => {
      localStorage.clear();
      mocks.finishPasskeySignIn.mockResolvedValue({
        success: true,
        access_token: "the-token",
      });
      const wrapper = await mountServerPage();
      expect(requests()).toEqual(["conditional"]);
      expect(isPasskeyUseRemembered("server-id")).toBe(false);

      await pressPasskey(wrapper);
      answerPrompt.resolve(credential);
      await flushPromises();
      expect(isPasskeyUseRemembered("server-id")).toBe(true);

      wrapper.unmount();
      sessionStorage.clear();
      getCredential.mockClear();
      await mountServerPage();
      expect(requests()).toEqual([undefined]);
    });

    it("opens over Remote Access on a server that is known here", async () => {
      rememberKnownServer(remoteId);

      await openRemotePage();

      expect(requests()).toEqual([undefined]);
    });

    it("stays closed on a server that is new on this device, also after continuing", async () => {
      const wrapper = await openRemotePage();
      expect(requests()).toEqual([]);

      await buttonWithText(wrapper, "Continue to sign in")!.trigger("click");
      await flushPromises();

      expect(requests()).toEqual(["conditional"]);
    });

    it.each([
      [
        "a passkey was only used on another server",
        () => {
          localStorage.clear();
          rememberPasskeyUse("other-server");
        },
      ],
      ["the user signed out in this tab", preventAutoLaunch],
      [
        "the complete login page is asked for",
        () => setLocation("?local=1", `https://${HOST}`),
      ],
      [
        "the app is in the Home Assistant sidebar",
        () => setLocation("hassio_ingress/server/", `https://${HOST}`),
      ],
      [
        "the page is for a dashboard",
        () => mocks.isDashboardViewer.mockReturnValue(true),
      ],
    ])("stays closed when %s", async (_when, arrange) => {
      arrange();

      await mountServerPage();

      expect(requests()).toEqual(["conditional"]);
    });

    it.each([
      [
        "passkeys only work on another address",
        () => {
          setLocation("", "https://music.lan");
          mocks.api.baseUrl = "https://music.lan";
        },
      ],
      [
        "another page frames the app",
        () => {
          vi.spyOn(window, "top", "get").mockReturnValue({} as Window);
        },
      ],
    ])("stays closed when %s", async (_when, arrange) => {
      arrange();

      await mountServerPage(redirecting);

      expect(mocks.startPasskeySignIn).not.toHaveBeenCalled();
      expect(mocks.startAuthorization).not.toHaveBeenCalled();
    });

    it("stays closed when nobody has a passkey on the server", async () => {
      await mountServerPage(signInMethod({ provider_id: "other" }));

      expect(getCredential).not.toHaveBeenCalled();
      expect(mocks.startAuthorization).not.toHaveBeenCalled();
    });

    it("gives way to the method that the administrator lets open by itself", async () => {
      mockSignInOptions({
        methods: [passkeyMethod, pocketId],
        passkey_rp_id: HOST,
        auto_launch_provider_id: pocketId.provider_id,
      });
      mockHostedFrontend();

      const wrapper = mountLogin();
      await flushPromises();

      expect(wrapper.text()).toContain("Taking you to Pocket ID…");
      expect(getCredential).not.toHaveBeenCalled();
    });
  });

  describe("on a page that is not on the address of the passkeys", () => {
    beforeEach(() => {
      setLocation("", "https://music.lan");
      mocks.api.baseUrl = "https://music.lan";
    });

    it("offers none when the server can't take it to that address", async () => {
      expect(labels(await mountServerPage())).toEqual([
        "Sign in with Pocket ID",
      ]);
    });

    it("sends the browser there like any other method", async () => {
      mocks.startAuthorization.mockReturnValue(new Promise(() => {}));
      const wrapper = await mountServerPage(redirecting);

      await pressPasskey(wrapper);

      expect(mocks.startPasskeySignIn).not.toHaveBeenCalled();
      expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
        "passkey",
        "https://music.lan/",
        { code_challenge: expect.any(String), redirect_target: "server" },
      );
      expect(buttons(wrapper)[0].attributes("aria-busy")).toBe("true");
    });
  });

  it("asks for none on the page of another server than the connected one", async () => {
    mocks.api.baseUrl = "https://other.example.com";

    expect(labels(await mountServerPage())).toEqual(["Sign in with Pocket ID"]);
  });

  it("signs in over Remote Access, where no identity provider has to return", async () => {
    const app = "app.music-assistant.io";
    setLocation(`?remote_id=${remoteId}`, `https://${app}`);
    rememberKnownServer(remoteId);
    mocks.api.isRemoteConnection.value = true;
    mocks.currentRemoteId.value = remoteId;
    mocks.api.baseUrl = "";
    mocks.finishPasskeySignIn.mockResolvedValue({ success: false });
    mockSignInOptions({ methods: [passkeyMethod], passkey_rp_id: app });
    const wrapper = mountLogin();
    await flushPromises();

    await pressPasskey(wrapper);

    expect(mocks.finishPasskeySignIn).toHaveBeenCalledOnce();
  });
});

describe("a failed sign-in on the login form", () => {
  async function mountForm() {
    mockSignInOptions({ methods: [signInMethod()] });
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: null,
      error: "Not available",
    });
    mockStandaloneFrontend();
    const wrapper = mountLogin();
    await flushPromises();
    await wrapper.find("input").setValue("http://music-assistant.local:8095");
    await wrapper.find("button").trigger("click");
    await flushPromises();
    return wrapper;
  }

  async function signInWithPassword(wrapper: VueWrapper) {
    await wrapper
      .find('input[placeholder="Enter your username"]')
      .setValue("marcel");
    await wrapper
      .find('input[placeholder="Enter your password"]')
      .setValue("wrong");
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Sign In")!
      .trigger("click");
  }

  async function refusePassword(wrapper: VueWrapper) {
    await signInWithPassword(wrapper);
    // App.vue signs in and hands back why that failed
    (
      wrapper.vm as unknown as {
        handleAuthenticationError: (error: unknown) => void;
      }
    ).handleAuthenticationError(new Error("Login failed"));
    await flushPromises();
  }

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("leaves the code of a device in the address for the app", async () => {
    setLocation("?user_code=RB4CSU66");
    const wrapper = await mountForm();

    await signInWithPassword(wrapper);

    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(window.location.search).toBe("?user_code=RB4CSU66");
  });

  it("shows a wrong password at the password field", async () => {
    const wrapper = await mountForm();

    await refusePassword(wrapper);

    expect(passwordError(wrapper)).toBe("Login failed");
    expect(signInError(wrapper)).toBeUndefined();
  });

  it("only shows why the last sign-in failed", async () => {
    const wrapper = await mountForm();
    await refusePassword(wrapper);

    await wrapper.findComponent(SignInMethodButton).trigger("click");
    await vi.waitFor(() => expect(signInError(wrapper)).toBe("Not available"));
    expect(passwordError(wrapper)).toBeUndefined();

    await signInWithPassword(wrapper);
    expect(signInError(wrapper)).toBeUndefined();
  });
});

describe("a sign-in returned on a direct connection", () => {
  const state = "the-state";
  const verifier = "v".repeat(43);
  const pendingKey = `ma.external_login.${state}`;
  const signedInUser = user({ user_id: "oidc-user", username: "oidc-user" });

  function savePending(overrides: object = {}) {
    sessionStorage.setItem(
      pendingKey,
      JSON.stringify({
        verifier,
        returnPath: "/#/albums",
        createdAt: Date.now(),
        ...overrides,
      }),
    );
  }

  function mockHomeAssistant() {
    mockSignInOptions({
      methods: [
        signInMethod({
          provider_id: "homeassistant",
          provider_type: "homeassistant",
          name: "Home Assistant",
        }),
      ],
    });
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: "https://ha.example.com/auth/authorize?state=x",
      state,
    });
  }

  async function startHomeAssistantSignIn() {
    const replaceLocation = vi
      .spyOn(window.location, "replace")
      .mockImplementation(() => {});
    const wrapper = mountLogin();
    await flushPromises();
    await wrapper.findComponent(SignInMethodButton).trigger("click");
    await flushPromises();
    expect(replaceLocation).toHaveBeenCalledOnce();
    wrapper.unmount();
  }

  beforeEach(() => {
    mockHostedFrontend();
    mocks.authenticateWithToken.mockResolvedValue({ user: signedInUser });
    mocks.exchangeAuthCode.mockResolvedValue({
      success: true,
      access_token: "oidc-token",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is completed on the server of the page, before the stored token", async () => {
    localStorage.setItem("ma_access_token", "stored-token");
    localStorage.setItem("mass_server_address", "http://other.local:8095");
    savePending();
    setLocation(`?code=the-code&state=${state}`);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("local-connect")).toEqual([
      ["http://localhost:3000"],
    ]);
    expect(mocks.connectRemote).not.toHaveBeenCalled();
    expect(mocks.exchangeAuthCode).toHaveBeenCalledExactlyOnceWith(
      state,
      "the-code",
      verifier,
    );
    expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
      "oidc-token",
    );
    expect(wrapper.emitted("authenticated")).toEqual([
      [{ token: "oidc-token", user: signedInUser }],
    ]);
    expect(mocks.setToken).not.toHaveBeenCalled();
    expect(mocks.routerReplace).toHaveBeenCalledExactlyOnceWith("/albums");
    expect(window.location.href).toBe("http://localhost:3000/#/albums");
  });

  it("is left for the page it was started on when it links an account", async () => {
    mocks.getToken.mockReturnValue("stored-token");
    savePending({
      purpose: "link",
      returnPath: "/#/settings/profile/security",
    });
    setLocation(`?code=the-code&state=${state}`);

    const wrapper = mountLogin();

    await flushPromises();
    // the app is signed in again with its own token
    expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
      "stored-token",
    );
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(mocks.setToken).not.toHaveBeenCalled();
    expect(mocks.routerReplace).toHaveBeenCalledExactlyOnceWith(
      "/settings/profile/security",
    );
    expect(takeReturnedLink()).toMatchObject({ state, code: "the-code" });
  });

  it("signs in with Home Assistant and goes back to the page it was started on", async () => {
    mockHomeAssistant();
    setLocation("#/albums");

    await startHomeAssistantSignIn();
    setLocation(`?code=the-code&state=${state}`);
    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
      "homeassistant",
      "http://localhost:3000/",
      { code_challenge: expect.any(String), redirect_target: "server" },
    );
    const [, , challenge] = mocks.startAuthorization.mock.calls[0];
    const [, , sentVerifier] = mocks.exchangeAuthCode.mock.calls[0];
    expect(createCodeChallenge(sentVerifier)).toBe(challenge!.code_challenge);
    expect(wrapper.emitted("authenticated")).toEqual([
      [{ token: "oidc-token", user: signedInUser }],
    ]);
    expect(mocks.setToken).not.toHaveBeenCalled();
    expect(mocks.routerReplace).toHaveBeenCalledExactlyOnceWith("/albums");
    expect(window.location.href).toBe("http://localhost:3000/#/albums");
  });

  it("brings the code of a device back into the address", async () => {
    mockHomeAssistant();
    setLocation("?user_code=RB4CSU66");

    await startHomeAssistantSignIn();
    setLocation(`?code=the-code&state=${state}`);
    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(window.location.search).toBe("?user_code=RB4CSU66");
  });

  it("brings the code of a device back when the server can't be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockHomeAssistant();
    setLocation("?user_code=RB4CSU66");
    await startHomeAssistantSignIn();
    setLocation(`?code=the-code&state=${state}`);
    mocks.serverInfo.value = null;
    vi.useFakeTimers();

    const wrapper = mountLogin();
    await vi.advanceTimersByTimeAsync(15100);
    await flushPromises();

    expect(wrapper.text()).toContain("Try Again");
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?user_code=RB4CSU66");
  });

  it("shows why Home Assistant refused it and offers the button again", async () => {
    mockHomeAssistant();
    await startHomeAssistantSignIn();
    setLocation(
      `?error=idp_refused&error_description=Not+allowed&state=${state}`,
    );

    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(signInError(wrapper)).toBe(
      "The sign-in was cancelled or refused at the identity provider.",
    );
    const button = wrapper.findComponent(SignInMethodButton);
    expect(button.text()).toBe("Sign in with Home Assistant");
    expect(button.attributes("disabled")).toBeUndefined();
  });

  it("is completed on the last used server when none serves the page", async () => {
    mockStandaloneFrontend();
    localStorage.setItem("mass_server_address", "http://other.local:8095");
    savePending();
    setLocation(`?code=the-code&state=${state}`);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("local-connect")).toEqual([
      ["http://other.local:8095"],
    ]);
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
  });

  it("shows why it was refused on the login form", async () => {
    savePending();
    setLocation(
      `?error=idp_refused&error_description=Not+allowed&state=${state}`,
    );

    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(signInError(wrapper)).toBe(
      "The sign-in was cancelled or refused at the identity provider.",
    );
    expect(passwordError(wrapper)).toBeUndefined();
    expect(window.location.search).toBe("");
  });

  it.each([
    { reason: "this browser didn't start", createdAt: null },
    { reason: "has expired", createdAt: Date.now() - 11 * 60 * 1000 },
  ])("is ignored when it $reason", async ({ createdAt }) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    if (createdAt) savePending({ createdAt });
    setLocation(`?code=the-code-of-a-sign-in&state=${state}`);

    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(mocks.setToken).not.toHaveBeenCalled();
    expect(wrapper.emitted("authenticated")).toBeUndefined();
    expect(wrapper.text()).toContain("Username");
    expect(window.location.search).toBe("");
  });

  it("leaves an ended guest session alone when this browser didn't start it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    sessionStorage.setItem("ma_guest_session_ended", "party");
    setLocation(`?code=the-code-of-a-sign-in&state=${state}`);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Your party session has ended");
    expect(sessionStorage.getItem("ma_guest_session_ended")).toBe("party");
    expect(wrapper.emitted("local-connect")).toBeUndefined();
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
  });

  it("still takes a code without a state for the login token", async () => {
    setLocation("?code=the-login-token");

    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.setToken).toHaveBeenCalledExactlyOnceWith(
      "the-login-token",
      undefined,
    );
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
  });
});

describe("the server address set for the dev server", () => {
  const devAddress = "http://dev-server.local:8095";

  async function visit() {
    const wrapper = mountLogin();
    await flushPromises();
    return wrapper;
  }

  function expectServerSelection(wrapper: VueWrapper) {
    expect(wrapper.emitted("local-connect")).toBeUndefined();
    expect(wrapper.text()).not.toContain("Username");
    expect(wrapper.find("input").exists()).toBe(true);
  }

  beforeEach(() => {
    mockStandaloneFrontend();
    vi.stubEnv("VITE_MA_SERVER_URL", devAddress);
  });

  it("goes straight to the login form in a fresh browser", async () => {
    const wrapper = await visit();

    expect(wrapper.emitted("local-connect")).toEqual([[devAddress]]);
    expect(wrapper.text()).toContain("Username");
    expect(localStorage.getItem("mass_server_address")).toBe(devAddress);
  });

  it("gives way to a saved server, also when that can't be reached", async () => {
    localStorage.setItem("mass_server_address", "http://saved.local:8095");
    vi.stubGlobal(
      "WebSocket",
      class {
        onerror: (() => void) | null = null;
        onopen: (() => void) | null = null;

        constructor(url: string) {
          const isSaved = url.includes("saved.local");
          queueMicrotask(() => (isSaved ? this.onerror : this.onopen)?.());
        }

        close() {}
      },
    );

    expectServerSelection(await visit());
  });

  it("gives way to a saved remote ID", async () => {
    mocks.getStoredRemoteId.mockReturnValue("ABCDEFGH1234512345ABCDEFGH");

    expect((await visit()).emitted("local-connect")).toBeUndefined();
  });

  it.each(["?join=abcd1234", "?dashboard=abcd1234", "?remote=1"])(
    "is not used for %s",
    async (query) => {
      setLocation(query);

      expect((await visit()).emitted("local-connect")).toBeUndefined();
    },
  );

  it("shows the server selection when it can't be reached", async () => {
    vi.stubGlobal(
      "WebSocket",
      class {
        onerror: (() => void) | null = null;

        constructor() {
          queueMicrotask(() => this.onerror?.());
        }
      },
    );

    expectServerSelection(await visit());
  });

  it("shows the server selection when it is no valid address", async () => {
    vi.stubGlobal(
      "WebSocket",
      class {
        constructor() {
          throw new SyntaxError("Invalid URL");
        }
      },
    );

    expectServerSelection(await visit());
  });

  it("is ignored in a production build", async () => {
    vi.stubEnv("DEV", false);

    expectServerSelection(await visit());
  });
});

describe("a stored token and the server it was stored for", () => {
  const remoteIdA = "ABCDEFGH1234512345ABCDEFGH";
  const remoteIdB = "ZYXWVUTS9876598765ZYXWVUTS";
  const addressA = "http://server-a.local:8095";
  const addressB = "http://server-b.local:8095";

  /** Store a token as an earlier visit did, for the given server if any. */
  function storeToken(connection?: string) {
    localStorage.setItem("ma_access_token", "stored-token");
    if (connection) {
      localStorage.setItem("ma_access_token_connection", connection);
    }
  }

  /** Mount the login page with the connection App.vue makes for it. */
  async function visit() {
    const { AuthManager } =
      await vi.importActual<typeof import("@/plugins/auth")>("@/plugins/auth");
    const authManager = new AuthManager();
    mocks.getToken.mockImplementation(() => authManager.getToken());
    mocks.getTokenFor.mockImplementation((identity) =>
      authManager.getTokenFor(identity),
    );
    mocks.setToken.mockImplementation((token, identity) =>
      authManager.setToken(token, identity),
    );
    mocks.clearAuth.mockImplementation(() => authManager.clearAuth());

    const wrapper = mountLogin({
      onLocalConnect: (address: string) => {
        mocks.api.isRemoteConnection.value = false;
        mocks.api.baseUrl = address;
      },
      onConnected: () => {
        mocks.api.isRemoteConnection.value = true;
        mocks.api.baseUrl = "";
      },
    });
    await flushPromises();
    return wrapper;
  }

  function expectSignInForm(wrapper: VueWrapper, connection: string) {
    expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
    expect(wrapper.emitted("authenticated")).toBeUndefined();
    expect(wrapper.text()).toContain("Username");
    expect(mocks.clearAuth).not.toHaveBeenCalled();
    expect(localStorage.getItem("ma_access_token")).toBe("stored-token");
    expect(localStorage.getItem("ma_access_token_connection")).toBe(connection);
  }

  function expectSignedIn(wrapper: VueWrapper) {
    expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
      "stored-token",
    );
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
  }

  beforeEach(() => {
    rememberKnownServer(remoteIdA);
    rememberKnownServer(remoteIdB);
  });

  afterEach(() => {
    mocks.api.isRemoteConnection.value = false;
    mocks.api.baseUrl = "";
  });

  it.each([
    ["the hosted app", "?", "https://app.music-assistant.io"],
    ["another origin in remote mode", "?remote=1&", undefined],
  ])(
    "asks to sign in for the remote_id of another server on %s",
    async (_name, query, origin) => {
      storeToken(`remote:${remoteIdA}`);
      setLocation(`${query}remote_id=${remoteIdB}`, origin);

      const wrapper = await visit();

      expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdB);
      expectSignInForm(wrapper, `remote:${remoteIdA}`);
    },
  );

  it("is used for the remote_id of its own server", async () => {
    storeToken(`remote:${remoteIdA}`);
    setLocation(`?remote=1&remote_id=${remoteIdA}`);

    expectSignedIn(await visit());
  });

  it("connects with a remote_id and leaves the code of a device for the app", async () => {
    storeToken(`remote:${remoteIdA}`);
    setLocation(
      `stable/?remote_id=${remoteIdA}&user_code=RB4CSU66`,
      "https://app.music-assistant.io",
    );

    expectSignedIn(await visit());

    expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdA);
    expect(window.location.search).toBe("?user_code=RB4CSU66");
  });

  it("asks to sign in for a stored remote ID of another server", async () => {
    storeToken(`remote:${remoteIdA}`);
    mocks.getStoredRemoteId.mockReturnValue(remoteIdB);
    setLocation("?remote=1");

    const wrapper = await visit();

    expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdB);
    expectSignInForm(wrapper, `remote:${remoteIdA}`);
  });

  it("asks to sign in for a stored remote ID outside remote mode", async () => {
    storeToken(`local:${addressA}`);
    mocks.getStoredRemoteId.mockReturnValue(remoteIdB);
    mockStandaloneFrontend();

    const wrapper = await visit();

    expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdB);
    expectSignInForm(wrapper, `local:${addressA}`);
  });

  it("asks to sign in for a stored address of another server", async () => {
    storeToken(`local:${addressA}`);
    localStorage.setItem("mass_server_address", addressB);
    mockStandaloneFrontend();

    const wrapper = await visit();

    expect(wrapper.emitted("local-connect")).toEqual([[addressB]]);
    expectSignInForm(wrapper, `local:${addressA}`);
  });

  it("is used for the stored address of its own server", async () => {
    storeToken(`local:${addressA}`);
    localStorage.setItem("mass_server_address", `${addressA}/`);
    mockStandaloneFrontend();

    expectSignedIn(await visit());
  });

  it("is used on the page of its own server, also below a path", async () => {
    storeToken("local:https://home.example.com/music");
    setLocation("music/", "https://home.example.com");
    mockHostedFrontend();

    expectSignedIn(await visit());
  });

  it("is used on a direct connection when no server is recorded with it", async () => {
    storeToken();
    localStorage.setItem("mass_server_address", addressB);
    mockStandaloneFrontend();

    expectSignedIn(await visit());
  });

  it("gives way to a login token the page returned with", async () => {
    storeToken("local:http://localhost:3000");
    setLocation("?code=the-login-token");
    mockHostedFrontend();

    const wrapper = await visit();

    expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
      "the-login-token",
    );
    expect(wrapper.emitted("authenticated")).toHaveLength(1);
  });

  it("is not used over a remote ID when no server is recorded with it", async () => {
    storeToken();
    localStorage.setItem("mass_server_address", addressA);
    mocks.getStoredRemoteId.mockReturnValue(remoteIdB);
    mockStandaloneFrontend();
    // nothing answers at the stored address
    vi.stubGlobal(
      "WebSocket",
      class {
        onerror?: () => void;
        constructor() {
          queueMicrotask(() => this.onerror?.());
        }
      },
    );

    const wrapper = await visit();

    expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdB);
    expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Username");
    expect(localStorage.getItem("ma_access_token")).toBe("stored-token");
  });

  it.each(["party_guest", "music_quiz_guest", "dashboard_viewer"])(
    "is used over a remote ID for the session of a %s after a reload",
    async (username) => {
      const token = `header.${btoa(JSON.stringify({ username }))}.signature`;
      sessionStorage.setItem("ma_guest_access_token", token);
      sessionStorage.setItem("ma_guest_remote_id", remoteIdB);
      setLocation("?remote=1");

      const wrapper = await visit();

      expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdB, {
        remember: false,
      });
      expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
        token,
      );
      expect(wrapper.emitted("authenticated")).toHaveLength(1);
    },
  );

  describe("a login token in the address", () => {
    const portal = "https://app.music-assistant.io";

    /** Leave the app for Home Assistant, which only the External URL allows by default. */
    async function startSignIn({
      query = `stable/?remote_id=${remoteIdA}`,
      origin = portal,
      state,
      canReturnToApp = false,
    }: {
      query?: string;
      origin?: string;
      state?: string;
      canReturnToApp?: boolean;
    } = {}) {
      mockSignInOptions({
        methods: [
          signInMethod({
            provider_id: "homeassistant",
            supports_remote_app: canReturnToApp,
          }),
        ],
      });
      mocks.serverInfo.value = {
        homeassistant_addon: false,
        server_id: "server-id",
        external_url: "https://music.example.com",
      };
      mocks.startAuthorization.mockResolvedValue({
        authorization_url: "https://ha.example.com/auth/authorize",
        state,
      });
      const replaceLocation = vi
        .spyOn(window.location, "replace")
        .mockImplementation(() => {});
      setLocation(query, origin);
      const wrapper = await visit();
      await wrapper
        .findAll("button")
        .find((b) => b.text().includes("Sign in with Home Assistant"))!
        .trigger("click");
      await flushPromises();
      expect(replaceLocation).toHaveBeenCalledOnce();
      const [, returnUrl] = mocks.startAuthorization.mock.calls[0];
      wrapper.unmount();
      mocks.authenticateWithToken.mockClear();
      mocks.connectRemote.mockClear();
      return new URL(returnUrl!);
    }

    /** Open the address the server returns the browser to. */
    function returnTo(address: URL, params: Record<string, string> = {}) {
      const url = new URL(address);
      url.search = new URLSearchParams({
        ...params,
        code: "the-login-token",
      }).toString();
      setLocation(url.pathname.slice(1) + url.search, url.origin);
      return visit();
    }

    function expectStoredForA(token: string) {
      expect(localStorage.getItem("ma_access_token")).toBe(token);
      expect(localStorage.getItem("ma_access_token_connection")).toBe(
        `remote:${remoteIdA}`,
      );
    }

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it.each([
      { name: "own address, session stored", remote: true, hasSession: true },
      { name: "own address, no session", remote: true, hasSession: false },
      { name: "hosted app, session stored", remote: false, hasSession: true },
      { name: "hosted app, no session", remote: false, hasSession: false },
    ])(
      "is dropped when this tab started no sign-in ($name)",
      async ({ remote, hasSession }) => {
        if (hasSession) storeToken(`remote:${remoteIdA}`);
        setLocation(
          `?remote_id=${remoteIdB}&code=the-login-token${remote ? "&remote=1" : ""}`,
          remote ? undefined : portal,
        );

        const wrapper = await visit();

        expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdB);
        expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain("Username");
        expect(window.location.search).not.toContain("code");
        if (hasSession) expectStoredForA("stored-token");
        else expect(localStorage.getItem("ma_access_token")).toBeNull();
      },
    );

    it.each([
      { name: "without a challenge", start: { state: "the-state" } },
      { name: "without a challenge or a state", start: {} },
      { name: "answered without a state", start: { canReturnToApp: true } },
    ])(
      "signs in on the server of a sign-in started $name",
      async ({ start }) => {
        const returnAddress = await startSignIn(start);
        const [, , challenge] = mocks.startAuthorization.mock.calls[0];
        expect(challenge !== undefined).toBe("canReturnToApp" in start);
        mocks.getStoredRemoteId.mockReturnValue(remoteIdA);

        const wrapper = await returnTo(returnAddress);

        expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdA);
        expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
          "the-login-token",
        );
        expect(wrapper.emitted("authenticated")).toHaveLength(1);
        expectStoredForA("the-login-token");
      },
    );

    it("signs in over the stored remote ID on a page outside remote mode", async () => {
      // a session of another server, so this one asks to sign in
      storeToken(`remote:${remoteIdB}`);
      mocks.getStoredRemoteId.mockReturnValue(remoteIdA);
      mockStandaloneFrontend();
      const returnAddress = await startSignIn({
        query: "",
        origin: "http://localhost:3000",
      });

      const wrapper = await returnTo(returnAddress);

      expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdA);
      expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
        "the-login-token",
      );
      expect(wrapper.emitted("authenticated")).toHaveLength(1);
      expectStoredForA("the-login-token");
    });

    it.each([
      { page: "in remote mode", query: undefined, origin: undefined },
      {
        page: "outside remote mode",
        query: "",
        origin: "http://localhost:3000",
      },
    ])(
      "returns to the server of the sign-in when another is stored meanwhile, $page",
      async ({ query, origin }) => {
        storeToken(`remote:${remoteIdB}`);
        mocks.getStoredRemoteId.mockReturnValue(remoteIdA);
        mockStandaloneFrontend();
        const returnAddress = await startSignIn({ query, origin });
        mocks.getStoredRemoteId.mockReturnValue(remoteIdB);

        const wrapper = await returnTo(returnAddress);

        expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdA);
        expect(wrapper.emitted("authenticated")).toHaveLength(1);
        expectStoredForA("the-login-token");
      },
    );

    it("is not expected from a sign-in that returns with a state", async () => {
      await startSignIn({ canReturnToApp: true, state: "the-state" });

      expect(takeRemoteSignIn()).toBeNull();
    });

    it("is not for an earlier remote server after a sign-in on a direct connection", async () => {
      saveRemoteSignIn(remoteIdA);
      mockHostedFrontend();

      await startSignIn({ query: "", origin: "http://localhost:3000" });

      expect(mocks.api.isRemoteConnection.value).toBe(false);
      expect(takeRemoteSignIn()).toBeNull();
    });

    it("is kept for the server of the sign-in when the address names another", async () => {
      const returnAddress = await startSignIn();

      const wrapper = await returnTo(returnAddress, { remote_id: remoteIdB });

      expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteIdB);
      expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
      expect(wrapper.text()).toContain("Username");
      expectStoredForA("the-login-token");
    });

    it("is dropped when the sign-in was started over ten minutes ago", async () => {
      const returnAddress = await startSignIn();
      const now = Date.now();
      vi.spyOn(Date, "now").mockReturnValue(now + 10 * 60 * 1000 + 1);

      await returnTo(returnAddress, { remote_id: remoteIdA });

      expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
      expect(localStorage.getItem("ma_access_token")).toBeNull();
    });

    it("is taken without the code of a device next to it", async () => {
      const returnAddress = await startSignIn({
        query: `stable/?remote_id=${remoteIdA}&user_code=RB4CSU66`,
      });
      mocks.getStoredRemoteId.mockReturnValue(remoteIdA);

      const wrapper = await returnTo(
        returnAddress,
        Object.fromEntries(returnAddress.searchParams),
      );

      expect(wrapper.emitted("authenticated")).toHaveLength(1);
      expect(window.location.search).toBe("?user_code=RB4CSU66");
    });

    it("is taken once per started sign-in", async () => {
      const returnAddress = await startSignIn();
      const first = await returnTo(returnAddress, { remote_id: remoteIdA });
      expect(first.emitted("authenticated")).toHaveLength(1);
      first.unmount();
      localStorage.clear();
      mocks.authenticateWithToken.mockClear();

      await returnTo(returnAddress, { remote_id: remoteIdA });

      expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
      expect(localStorage.getItem("ma_access_token")).toBeNull();
    });
  });
});

describe("Home Assistant sign in over Remote Access", () => {
  const portal = "https://app.music-assistant.io";
  const remoteId = "ABCDEFGH1234512345ABCDEFGH";
  const state = "w.0123456789abcdefghijABCDEFGHIJ";
  const haCode = "3f9c1b2e7d4a4c0e9b8a6f5d2c1e0b9a";
  const verifier = "v".repeat(43);
  const pendingKey = `ma.external_login.${state}`;
  const authorizationUrl = "https://ha.example.com/auth/authorize?state=x";
  const signedInUser = user({
    user_id: "ha-user",
    username: "ha-user",
    role: UserRole.ADMIN,
  });
  let replaceLocation: MockInstance<Location["replace"]>;

  function mockProviders(supportsRemoteApp: boolean) {
    mockSignInOptions({
      methods: [
        signInMethod({
          provider_id: "homeassistant",
          supports_remote_app: supportsRemoteApp,
        }),
      ],
    });
  }

  function savePending(overrides: object = {}) {
    sessionStorage.setItem(
      pendingKey,
      JSON.stringify({
        verifier,
        remoteId,
        returnPath: "/",
        createdAt: Date.now(),
        ...overrides,
      }),
    );
  }

  async function clickHomeAssistant(wrapper: VueWrapper) {
    const button = wrapper
      .findAll("button")
      .find((b) => b.text().includes("Sign in with Home Assistant"));
    await button!.trigger("click");
    await flushPromises();
  }

  beforeEach(() => {
    rememberKnownServer(remoteId);
    replaceLocation = vi
      .spyOn(window.location, "replace")
      .mockImplementation(() => {});
    mocks.authenticateWithToken.mockResolvedValue({ user: signedInUser });
    mocks.exchangeAuthCode.mockResolvedValue({
      success: true,
      access_token: "ha-token",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the button when Home Assistant can return to the remote app", async () => {
    mockProviders(true);
    setLocation(`?remote_id=${remoteId}`, portal);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Sign in with Home Assistant");
  });

  it("hides the button on another origin, which the sign-in can't return to", async () => {
    mockProviders(true);
    setLocation(`?remote=1&remote_id=${remoteId}`);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.text()).toContain("Username");
    expect(wrapper.text()).not.toContain("Sign in with Home Assistant");
  });

  it("starts the sign-in with the challenge of a remembered verifier", async () => {
    mockProviders(true);
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: authorizationUrl,
      state,
    });
    setLocation(`?remote_id=${remoteId}`, portal);
    const wrapper = mountLogin();
    await flushPromises();

    await clickHomeAssistant(wrapper);

    const pending = JSON.parse(sessionStorage.getItem(pendingKey)!);
    expect(pending).toMatchObject({ remoteId, returnPath: "/" });
    expect(mocks.startAuthorization).toHaveBeenCalledWith(
      "homeassistant",
      `${portal}/`,
      {
        code_challenge: createCodeChallenge(pending.verifier),
        redirect_target: "app",
      },
    );
    expect(replaceLocation).toHaveBeenCalledWith(authorizationUrl);
  });

  it("keeps today's flow when the server answers without a state", async () => {
    mockProviders(true);
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: authorizationUrl,
    });
    setLocation(`?remote_id=${remoteId}`, portal);
    const wrapper = mountLogin();
    await flushPromises();

    await clickHomeAssistant(wrapper);

    expect(mocks.startAuthorization.mock.calls[0][2]).toBeDefined();
    expect(pendingSignIns()).toEqual([]);
    expect(replaceLocation).toHaveBeenCalledWith(authorizationUrl);
  });

  it("returns to the server when only an External URL allows it", async () => {
    mockProviders(false);
    mocks.serverInfo.value = {
      homeassistant_addon: false,
      server_id: "server-id",
      external_url: "https://music.example.com",
    };
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: authorizationUrl,
    });
    setLocation(`?remote_id=${remoteId}`, portal);
    const wrapper = mountLogin();
    await flushPromises();

    await clickHomeAssistant(wrapper);

    expect(mocks.startAuthorization).toHaveBeenCalledWith(
      "homeassistant",
      `${portal}/`,
      undefined,
    );
    expect(pendingSignIns()).toEqual([]);
    expect(replaceLocation).toHaveBeenCalledWith(authorizationUrl);
  });

  it("refuses an authorization URL that isn't http or https", async () => {
    mockProviders(true);
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: "javascript:alert(1)",
      state,
    });
    setLocation(`?remote_id=${remoteId}`, portal);
    const wrapper = mountLogin();
    await flushPromises();

    await clickHomeAssistant(wrapper);

    expect(replaceLocation).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(pendingKey)).toBeNull();
  });

  it("completes a returned sign-in before trying the stored token", async () => {
    const storedRemoteId = "ZYXWVUTS9876598765ZYXWVUTS";
    localStorage.setItem("ma_access_token", "stored-token");
    mocks.getStoredRemoteId.mockReturnValue(storedRemoteId);
    savePending();
    setLocation(`?code=${haCode}&state=${state}`, portal);

    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteId);
    expect(mocks.exchangeAuthCode).toHaveBeenCalledWith(
      state,
      haCode,
      verifier,
    );
    expect(mocks.authenticateWithToken).toHaveBeenCalledExactlyOnceWith(
      "ha-token",
    );
    expect(wrapper.emitted("authenticated")).toEqual([
      [{ token: "ha-token", user: signedInUser }],
    ]);
    expect(mocks.setToken).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
    expect(sessionStorage.getItem(pendingKey)).toBeNull();
  });

  it("never takes a returned code for a token without its pending sign-in", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    setLocation(`?code=${haCode}&state=${state}`, portal);

    mountLogin();

    await flushPromises();
    expect(mocks.setToken).not.toHaveBeenCalled();
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
  });

  it("shows the reason on the login form when the exchange fails", async () => {
    mockProviders(true);
    mocks.exchangeAuthCode.mockResolvedValue({
      success: false,
      error: "This sign-in is invalid or has expired",
      translation_key: "sign_in_expired",
    });
    savePending();
    setLocation(`?code=${haCode}&state=${state}`, portal);

    const wrapper = mountLogin();

    await flushPromises();
    expect(wrapper.emitted("authenticated")).toBeUndefined();
    expect(wrapper.text()).toContain("Sign in with Home Assistant");
    expect(signInError(wrapper)).toBe(
      "This sign-in has expired or was already used. Please sign in again.",
    );
    expect(passwordError(wrapper)).toBeUndefined();
  });

  it("shows why Home Assistant refused the sign-in", async () => {
    mockProviders(true);
    savePending();
    setLocation(
      `?error=access_denied&error_description=Not+allowed&state=${state}`,
      portal,
    );

    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.connectRemote).toHaveBeenCalledExactlyOnceWith(remoteId);
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(signInError(wrapper)).toBe("Not allowed");
    expect(passwordError(wrapper)).toBeUndefined();
  });

  it("shows a sentence when a refused sign-in has no description", async () => {
    mockProviders(true);
    savePending();
    setLocation(`?error=access_denied&state=${state}`, portal);

    const wrapper = mountLogin();

    await flushPromises();
    expect(signInError(wrapper)).toBe(
      "The sign-in was cancelled or refused at the identity provider.",
    );
  });

  it("shows the connection error when the server can't be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.connectRemote.mockRejectedValue(new Error("Server is offline"));
    savePending();
    setLocation(`?code=${haCode}&state=${state}`, portal);

    const wrapper = mountLogin();

    await flushPromises();
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Server is offline");
  });

  it("completes a sign-in handed over from another tab without reconnecting", async () => {
    mockProviders(true);
    setLocation(`?remote_id=${remoteId}`, portal);
    const wrapper = mountLogin();
    await flushPromises();
    savePending();

    const callbackPage = new BroadcastChannel("ma-external-login");
    callbackPage.postMessage({
      type: "ma-external-login",
      state,
      code: haCode,
    });
    await vi.waitFor(() =>
      expect(wrapper.emitted("authenticated")).toBeDefined(),
    );
    callbackPage.close();

    expect(mocks.connectRemote).toHaveBeenCalledOnce();
    expect(mocks.exchangeAuthCode).toHaveBeenCalledWith(
      state,
      haCode,
      verifier,
    );
  });

  it("leaves a link handed over from another tab for the page it was started on", async () => {
    mockProviders(true);
    setLocation(`?remote_id=${remoteId}`, portal);
    const wrapper = mountLogin();
    await flushPromises();
    savePending({ purpose: "link" });

    const callbackPage = new BroadcastChannel("ma-external-login");
    callbackPage.postMessage({
      type: "ma-external-login",
      state,
      code: haCode,
    });
    await vi.waitFor(() =>
      expect(sessionStorage.getItem(pendingKey)).toBeNull(),
    );
    callbackPage.close();

    expect(takeReturnedLink()).toMatchObject({ state, code: haCode });
    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(wrapper.emitted("authenticated")).toBeUndefined();
  });

  it("leaves another server before completing a sign-in handed over for its own", async () => {
    const otherRemoteId = "ZYXWVUTS9876598765ZYXWVUTS";
    rememberKnownServer(otherRemoteId);
    mockProviders(true);
    setLocation(`?remote_id=${otherRemoteId}`, portal);
    const wrapper = mountLogin();
    await flushPromises();
    savePending();
    mocks.disconnectRemote.mockClear();
    mocks.apiDisconnect.mockClear();

    const callbackPage = new BroadcastChannel("ma-external-login");
    callbackPage.postMessage({
      type: "ma-external-login",
      state,
      code: haCode,
    });
    await vi.waitFor(() =>
      expect(wrapper.emitted("authenticated")).toBeDefined(),
    );
    callbackPage.close();

    expect(mocks.disconnectRemote).toHaveBeenCalledOnce();
    expect(mocks.apiDisconnect).toHaveBeenCalledOnce();
    expect(mocks.connectRemote).toHaveBeenLastCalledWith(remoteId);
    expect(mocks.exchangeAuthCode).toHaveBeenCalledWith(
      state,
      haCode,
      verifier,
    );
  });
});

describe("a server that is new on this device", () => {
  const remoteId = "ABCDEFGH1234512345ABCDEFGH";
  const portal = "https://app.music-assistant.io";
  const newServerTitle = "New server on this device";

  async function openPage(query = "", origin?: string) {
    setLocation(query, origin);
    const wrapper = mountLogin({
      onConnected: () => (mocks.api.isRemoteConnection.value = true),
    });
    await flushPromises();
    return wrapper;
  }

  /** Open the page with a stored session, which the server refuses unless told otherwise. */
  function openWithStoredSession(query = "?remote=1") {
    localStorage.setItem("ma_access_token", "stored-token");
    mocks.getStoredRemoteId.mockReturnValue(remoteId);
    mockStandaloneFrontend();
    return openPage(query);
  }

  /** Let the server refuse every token, as api shows it in its state. */
  function refuseTokens() {
    mocks.authenticateWithToken.mockImplementation(async () => {
      mocks.apiState.value = "authenticating";
      await Promise.resolve();
      mocks.apiState.value = "auth_required";
      throw new Error("expired");
    });
  }

  async function typeRemoteId(wrapper: VueWrapper) {
    const inputs = wrapper.findAll("input");
    const parts = ["ABCDEFGH", "12345", "12345", "ABCDEFGH"];
    expect(inputs).toHaveLength(parts.length);
    for (const [index, part] of parts.entries()) {
      await inputs[index].setValue(part);
    }
    await buttonWithText(wrapper, "Connect")!.trigger("click");
    await flushPromises();
  }

  function returnRefusedSignIn() {
    sessionStorage.setItem(
      "ma.external_login.the-state",
      JSON.stringify({
        verifier: "v",
        remoteId,
        returnPath: "/",
        createdAt: Date.now(),
      }),
    );
    mocks.exchangeAuthCode.mockResolvedValue({
      success: false,
      error: "Not allowed",
    });
    return openPage("?code=the-code&state=the-state", portal);
  }

  async function reconnectWithRefusedSession() {
    mocks.apiState.value = "reconnecting";
    mocks.api.isRemoteConnection.value = true;
    mocks.currentRemoteId.value = remoteId;
    const wrapper = await openPage("", portal);
    for (const state of ["connected", "authenticating", "auth_required"]) {
      mocks.apiState.value = state;
      await flushPromises();
    }
    return wrapper;
  }

  function expectNewServerStep(wrapper: VueWrapper) {
    expect(wrapper.text()).toContain(newServerTitle);
    expect(wrapper.text()).not.toContain("Username");
    expect(wrapper.text()).not.toContain("Sign in with");
  }

  function expectSignInStep(wrapper: VueWrapper) {
    expect(wrapper.text()).toContain("Username");
    expect(wrapper.text()).not.toContain(newServerTitle);
  }

  function continueToSignIn(wrapper: VueWrapper) {
    return buttonWithText(wrapper, "Continue to sign in")!.trigger("click");
  }

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockSignInOptions({
      methods: [signInMethod({ provider_id: "homeassistant" })],
    });
    mocks.serverInfo.value = {
      homeassistant_addon: false,
      server_id: "server-id",
      name: "Test server",
      external_url: "https://music.example.com",
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    mocks.api.isRemoteConnection.value = false;
  });

  describe.each([
    {
      route: "a remote_id in the address",
      open: () => openPage(`?remote_id=${remoteId}`, portal),
    },
    {
      route: "the stored remote ID",
      open: () => {
        mocks.getTokenFor.mockReturnValue(null);
        return openWithStoredSession();
      },
    },
    {
      route: "a typed remote ID",
      open: async () => {
        const wrapper = await openPage("", portal);
        await typeRemoteId(wrapper);
        return wrapper;
      },
    },
    {
      route: "the stored remote ID outside remote mode",
      open: () => {
        refuseTokens();
        return openWithStoredSession("");
      },
    },
    {
      route: "a stored session that is refused",
      open: () => {
        refuseTokens();
        return openWithStoredSession();
      },
    },
    { route: "a returned sign-in that is refused", open: returnRefusedSignIn },
    {
      route: "a reconnect with a refused session",
      open: reconnectWithRefusedSession,
    },
  ])("reached through $route", ({ open }) => {
    it("gets a step of its own before the sign-in step", async () => {
      const wrapper = await open();
      expectNewServerStep(wrapper);

      await continueToSignIn(wrapper);

      expectSignInStep(wrapper);
    });

    it("goes to the sign-in step when it is known", async () => {
      rememberKnownServer(remoteId);

      expectSignInStep(await open());
    });
  });

  it("shows the name and the remote ID of the server", async () => {
    const wrapper = await openPage(`?remote_id=${remoteId}`, portal);

    expect(wrapper.text()).toContain("Test server");
    expect(wrapper.text()).toContain("ABCDEFGH-12345-12345-ABCDEFGH");
  });

  it("shows nothing of the sign-in while its methods are loading", async () => {
    refuseTokens();
    mocks.getSignInOptions.mockReturnValue(new Promise(() => {}));

    expect(await openWithStoredSession().then((w) => w.text())).not.toContain(
      "Username",
    );
  });

  it("is not known yet once the user continues", async () => {
    const wrapper = await openPage(`?remote_id=${remoteId}`, portal);
    await continueToSignIn(wrapper);
    expect(isKnownServer(remoteId)).toBe(false);
    wrapper.unmount();

    expectNewServerStep(await openPage(`?remote_id=${remoteId}`, portal));
  });

  it("keeps the sign-in step after a wrong password", async () => {
    const wrapper = await openPage(`?remote_id=${remoteId}`, portal);
    await continueToSignIn(wrapper);

    for (const state of ["authenticating", "auth_required"]) {
      mocks.apiState.value = state;
      await flushPromises();
    }

    expectSignInStep(wrapper);
  });

  it("goes back to the server choice for another server", async () => {
    const wrapper = await openPage(`?remote_id=${remoteId}`, portal);

    await buttonWithText(wrapper, "Use different server")!.trigger("click");

    expect(mocks.disconnectRemote).toHaveBeenCalled();
    expect(mocks.apiDisconnect).toHaveBeenCalled();
    expect(buttonWithText(wrapper, "Connect")).toBeDefined();
    expect(wrapper.text()).not.toContain(newServerTitle);
  });

  it("gets no step of its own when it accepts the stored session", async () => {
    const wrapper = await openWithStoredSession();

    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(wrapper.text()).not.toContain(newServerTitle);
  });

  it("gets no step of its own on a direct connection", async () => {
    mockHostedFrontend();

    expectSignInStep(await openPage());
  });

  it("gets no step of its own when a guest joins", async () => {
    const wrapper = await openPage(
      `?remote_id=${remoteId}&join=abcd1234`,
      portal,
    );

    expect(wrapper.emitted("authenticated")).toHaveLength(1);
    expect(wrapper.text()).not.toContain(newServerTitle);
  });

  it("takes only the session of a guest for a join code", async () => {
    mocks.isGuestSessionToken.mockReturnValue(false);

    const wrapper = await openPage(
      `?remote_id=${remoteId}&join=abcd1234`,
      portal,
    );

    expect(mocks.setToken).not.toHaveBeenCalled();
    expect(wrapper.emitted("authenticated")).toBeUndefined();
    expect(wrapper.text()).toContain("Couldn't join the party");
    expect(mocks.isGuestSessionToken).toHaveBeenCalledWith("guest-token");
  });
});

describe("credentials field input behavior", () => {
  it("marks username and password inputs for autofill and disables mobile autocorrect", async () => {
    mockStandaloneFrontend();
    const wrapper = mountLogin();
    await flushPromises();

    await wrapper.find("input").setValue("http://music-assistant.local:8095");
    await wrapper.find("button").trigger("click");
    await flushPromises();

    const usernameInput = wrapper.find(
      'input[placeholder="Enter your username"]',
    );
    const passwordInput = wrapper.find(
      'input[placeholder="Enter your password"]',
    );

    expect(usernameInput.attributes()).toMatchObject({
      autocomplete: "username webauthn",
      autocapitalize: "none",
      autocorrect: "off",
      spellcheck: "false",
    });
    expect(passwordInput.attributes()).toMatchObject({
      autocomplete: "current-password",
      autocapitalize: "none",
      autocorrect: "off",
      spellcheck: "false",
    });
  });
});

describe("the sign-in policy of the server", () => {
  const remoteId = "ABCDEFGH1234512345ABCDEFGH";
  const portal = "https://app.music-assistant.io";
  const authorizationUrl = "https://id.example.com/authorize";
  const pocketId = signInMethod({
    provider_id: "oidc--1",
    name: "Pocket ID",
  });
  let replaceLocation: MockInstance<Location["replace"]>;

  function mockPolicy(options: Partial<SignInOptions> = {}) {
    mockSignInOptions({ methods: [pocketId], ...options });
  }

  function mockAutoLaunch(method: Partial<SignInMethod> = {}) {
    mockPolicy({
      methods: [{ ...pocketId, ...method }],
      auto_launch_provider_id: "oidc--1",
    });
  }

  async function openPage(query = "", origin?: string) {
    setLocation(query, origin);
    const wrapper = mountLogin();
    await flushPromises();
    return wrapper;
  }

  async function letTimePass() {
    await vi.advanceTimersByTimeAsync(5000);
    await flushPromises();
  }

  function hasPasswordForm(wrapper: VueWrapper) {
    return wrapper.find('input[autocomplete~="username"]').exists();
  }

  async function expectNothingOpens(wrapper: VueWrapper) {
    expect(wrapper.text()).toContain("Sign in with Pocket ID");
    await letTimePass();
    expect(mocks.startAuthorization).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Sign in with Pocket ID");
  }

  beforeEach(() => {
    rememberKnownServer(remoteId);
    vi.useFakeTimers();
    vi.stubGlobal("stop", vi.fn());
    vi.spyOn(console, "error").mockImplementation(() => {});
    replaceLocation = vi
      .spyOn(window.location, "replace")
      .mockImplementation(() => {});
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: authorizationUrl,
      state: "the-state",
    });
    mockHostedFrontend();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the password form alone when the methods can't be loaded", async () => {
    mocks.getSignInOptions.mockRejectedValue(new Error("Connection lost"));

    const wrapper = await openPage();
    await letTimePass();

    expect(hasPasswordForm(wrapper)).toBe(true);
    expect(wrapper.findComponent(SignInMethodButton).exists()).toBe(false);
    expect(mocks.startAuthorization).not.toHaveBeenCalled();
  });

  describe("with password sign-in off", () => {
    it("shows only the buttons of the methods", async () => {
      mockPolicy({ password_enabled: false });

      const wrapper = await openPage();

      expect(wrapper.text()).toContain("Sign in with Pocket ID");
      expect(hasPasswordForm(wrapper)).toBe(false);
    });

    it("shows the form for ?local=1, which stays in the address", async () => {
      mockPolicy({ password_enabled: false });

      const wrapper = await openPage("?local=1");

      expect(hasPasswordForm(wrapper)).toBe(true);
      expect(wrapper.text()).toContain("Sign in with Pocket ID");
      expect(window.location.search).toBe("?local=1");
    });

    it("shows the form when no method is available", async () => {
      mockPolicy({
        methods: [{ ...pocketId, available: false }],
        password_enabled: false,
      });

      const wrapper = await openPage();

      expect(hasPasswordForm(wrapper)).toBe(true);
      expect(wrapper.text()).not.toContain("Sign in with Pocket ID");
    });

    it("keeps the form when a sign-in started from ?local=1 is refused", async () => {
      mockPolicy({ password_enabled: false });
      sessionStorage.setItem(
        "ma.external_login.the-state",
        JSON.stringify({
          verifier: "v",
          returnPath: "/?local=1#/albums",
          createdAt: Date.now(),
        }),
      );

      const wrapper = await openPage("?error=idp_refused&state=the-state");

      expect(signInError(wrapper)).toBeDefined();
      expect(hasPasswordForm(wrapper)).toBe(true);
    });

    it("joins a party without asking for anything", async () => {
      mockPolicy({
        password_enabled: false,
        auto_launch_provider_id: "oidc--1",
      });

      const wrapper = await openPage("?join=abcd1234");

      expect(wrapper.emitted("authenticated")).toHaveLength(1);
      expect(mocks.getSignInOptions).not.toHaveBeenCalled();
    });
  });

  describe("with a method that opens by itself", () => {
    it("says where it goes and starts the sign-in after a moment", async () => {
      mockAutoLaunch();

      const wrapper = await openPage();

      await vi.advanceTimersByTimeAsync(1000);
      expect(wrapper.text()).toContain("Taking you to Pocket ID…");
      expect(mocks.startAuthorization).not.toHaveBeenCalled();
      await letTimePass();
      expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
        "oidc--1",
        "http://localhost:3000/",
        { code_challenge: expect.any(String), redirect_target: "server" },
      );
      expect(replaceLocation).toHaveBeenCalledWith(authorizationUrl);
      expect(wrapper.text()).toContain("Taking you to Pocket ID…");
    });

    it("does so once per tab", async () => {
      mockAutoLaunch();
      const first = await openPage();
      await letTimePass();
      expect(mocks.startAuthorization).toHaveBeenCalledOnce();
      first.unmount();
      mocks.startAuthorization.mockClear();

      await expectNothingOpens(await openPage());
    });

    it("stops on request and shows the normal page", async () => {
      mockAutoLaunch();
      const wrapper = await openPage();

      await buttonWithText(wrapper, "Use another way to sign in")!.trigger(
        "click",
      );

      expect(hasPasswordForm(wrapper)).toBe(true);
      await expectNothingOpens(wrapper);
    });

    it("stops on request while the server is still starting it", async () => {
      mockAutoLaunch();
      const answer = Promise.withResolvers<AuthorizationStart>();
      mocks.startAuthorization.mockReturnValue(answer.promise);
      const wrapper = await openPage();
      await letTimePass();

      await buttonWithText(wrapper, "Use another way to sign in")!.trigger(
        "click",
      );
      answer.resolve({ authorization_url: authorizationUrl });
      await flushPromises();

      expect(replaceLocation).not.toHaveBeenCalled();
      expect(hasPasswordForm(wrapper)).toBe(true);
      const method = wrapper.getComponent(SignInMethodButton);
      expect(method.attributes("disabled")).toBeUndefined();
    });

    it("shows why it could not be started", async () => {
      mockAutoLaunch();
      mocks.startAuthorization.mockResolvedValue({
        authorization_url: null,
        error: "Not available",
      });

      const wrapper = await openPage();
      await letTimePass();

      expect(signInError(wrapper)).toBe("Not available");
    });

    it("does not start it once the connection dropped", async () => {
      mockAutoLaunch();
      const wrapper = await openPage();

      mocks.apiState.value = "reconnecting";
      await letTimePass();

      expect(mocks.startAuthorization).not.toHaveBeenCalled();
      expect(wrapper.text()).toContain("Reconnecting");
    });

    describe("in the desktop app", () => {
      const invoke = vi.fn();
      let answer: PromiseWithResolvers<ExternalLoginAnswer | null>;

      beforeEach(() => {
        answer = Promise.withResolvers();
        invoke.mockReset().mockImplementation((command: string) => {
          if (command === "start_sign_in_listener") {
            return Promise.resolve("http://127.0.0.1:50123/auth/callback");
          }
          return command === "wait_for_sign_in_return"
            ? answer.promise
            : Promise.resolve(null);
        });
        window.__TAURI__ = { core: { invoke } };
        mockAutoLaunch();
      });

      afterEach(() => {
        delete window.__TAURI__;
      });

      it("opens the system browser once and shows the normal page", async () => {
        const wrapper = await openPage();
        expect(wrapper.text()).toContain("Taking you to Pocket ID…");
        await letTimePass();

        const pagesOpened = () =>
          invoke.mock.calls.filter(
            ([command]) => command === "open_sign_in_page",
          );
        expect(pagesOpened()).toEqual([
          ["open_sign_in_page", { url: authorizationUrl }],
        ]);
        expect(replaceLocation).not.toHaveBeenCalled();
        expect(hasPasswordForm(wrapper)).toBe(true);
        expect(wrapper.text()).toContain("Complete sign-in in your browser");
        expect(
          wrapper.getComponent(SignInMethodButton).attributes("disabled"),
        ).toBeUndefined();

        // nobody signed in for as long as the app listens
        answer.resolve(null);
        await flushPromises();
        expect(wrapper.text()).not.toContain("Complete sign-in");
        mocks.startAuthorization.mockClear();
        await expectNothingOpens(wrapper);
        expect(pagesOpened()).toHaveLength(1);
      });

      it("stays out of the browser when the user takes another way", async () => {
        const start = Promise.withResolvers<AuthorizationStart>();
        mocks.startAuthorization.mockReturnValue(start.promise);
        const wrapper = await openPage();
        await letTimePass();

        await buttonWithText(wrapper, "Use another way to sign in")!.trigger(
          "click",
        );
        start.resolve({
          authorization_url: authorizationUrl,
          state: "the-state",
        });
        await flushPromises();

        const commands = invoke.mock.calls.map(([command]) => command);
        expect(commands).toEqual([
          "start_sign_in_listener",
          "stop_sign_in_listener",
        ]);
        expect(pendingSignIns()).toEqual([]);
        expect(hasPasswordForm(wrapper)).toBe(true);
      });

      it("shows why the sign-in was refused, as on a return to the page", async () => {
        const wrapper = await openPage();
        await letTimePass();

        answer.resolve({
          state: "the-state",
          code: null,
          error: "idp_refused",
          error_description: "In English",
        });
        await letTimePass();

        expect(signInError(wrapper)).toBe(
          "The sign-in was cancelled or refused at the identity provider.",
        );
        expect(hasPasswordForm(wrapper)).toBe(true);
      });

      it("signs in with the code the browser returned with", async () => {
        mocks.exchangeAuthCode.mockResolvedValue({
          success: true,
          access_token: "the-token",
        });
        mocks.authenticateWithToken.mockResolvedValue({ user: user() });
        const wrapper = await openPage();
        await letTimePass();

        answer.resolve({
          state: "the-state",
          code: "the-code",
          error: null,
          error_description: null,
        });
        await letTimePass();

        expect(mocks.exchangeAuthCode).toHaveBeenCalledExactlyOnceWith(
          "the-state",
          "the-code",
          expect.any(String),
        );
        expect(wrapper.emitted("authenticated")).toEqual([
          [{ token: "the-token", user: user() }],
        ]);
      });
    });

    it("opens nothing that isn't among the buttons", async () => {
      mockPolicy({ auto_launch_provider_id: "oidc--gone" });

      await expectNothingOpens(await openPage());
    });

    it("opens nothing with ?local=1", async () => {
      mockAutoLaunch();

      await expectNothingOpens(await openPage("?local=1"));
    });

    it("opens nothing on Home Assistant ingress", async () => {
      mockAutoLaunch();

      await expectNothingOpens(await openPage("hassio_ingress/server/"));
    });

    it("opens nothing while another page frames the app", async () => {
      mockAutoLaunch();
      vi.spyOn(window, "top", "get").mockReturnValue({} as Window);

      await expectNothingOpens(await openPage());
    });

    it("opens nothing for a dashboard code", async () => {
      mockAutoLaunch();
      mockStandaloneFrontend();
      localStorage.setItem("mass_server_address", "http://localhost:3000");

      await expectNothingOpens(await openPage("?dashboard=abcd1234"));
    });

    it.each([
      "?error=idp_refused&state=unknown",
      "?code=the-code&state=unknown",
      "?error=access_denied",
    ])("opens nothing after a sign-in returned with %s", async (query) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      mockAutoLaunch();

      await expectNothingOpens(await openPage(query));
    });

    it("opens nothing after the user chose a method, as from ?local=1", async () => {
      mockAutoLaunch();
      const first = await openPage("?local=1");
      await first.getComponent(SignInMethodButton).trigger("click");
      await flushPromises();
      expect(mocks.startAuthorization).toHaveBeenCalledOnce();
      first.unmount();
      mocks.startAuthorization.mockClear();

      // the server can send the user back to the plain address
      await expectNothingOpens(await openPage());
    });

    it("shows why a sign-in was refused instead of opening it again", async () => {
      mockAutoLaunch();
      sessionStorage.setItem(
        "ma.external_login.the-state",
        JSON.stringify({
          verifier: "v",
          returnPath: "/",
          createdAt: Date.now(),
        }),
      );

      const wrapper = await openPage("?error=idp_refused&state=the-state");

      expect(signInError(wrapper)).toBeDefined();
      await expectNothingOpens(wrapper);
    });

    it("signs in with the stored token instead", async () => {
      mockAutoLaunch();
      localStorage.setItem("ma_access_token", "stored-token");

      const wrapper = await openPage();
      await letTimePass();

      expect(wrapper.emitted("authenticated")).toHaveLength(1);
      expect(mocks.startAuthorization).not.toHaveBeenCalled();
    });

    it("opens nothing on a server that is new on this device, also after continuing", async () => {
      localStorage.clear();
      mockAutoLaunch();
      const wrapper = await openPage(`?remote_id=${remoteId}`, portal);
      expect(wrapper.text()).toContain("New server on this device");
      await letTimePass();
      expect(wrapper.text()).toContain("New server on this device");

      await buttonWithText(wrapper, "Continue to sign in")!.trigger("click");

      await expectNothingOpens(wrapper);
    });

    it("opens a method that can return to the remote app over Remote Access", async () => {
      mockAutoLaunch();

      const wrapper = await openPage(`?remote_id=${remoteId}`, portal);

      expect(wrapper.text()).toContain("Taking you to Pocket ID…");
      await letTimePass();
      expect(mocks.startAuthorization).toHaveBeenCalledOnce();
    });

    it.each([
      {
        place: "the remote app",
        supportsRemoteApp: false,
        open: () => openPage(`?remote_id=${remoteId}`, portal),
      },
      {
        // the remote app is the only place a sign-in over Remote Access returns to
        place: "an app on another address",
        supportsRemoteApp: true,
        open: () => {
          // a session that ended, of a server reached by its Remote ID
          mockStandaloneFrontend();
          mocks.getStoredRemoteId.mockReturnValue(remoteId);
          localStorage.setItem("ma_access_token", "old-token");
          mocks.authenticateWithToken.mockRejectedValue(new Error("expired"));
          return openPage();
        },
      },
    ])(
      "leaves a method that can't return to $place to its button",
      async ({ supportsRemoteApp, open }) => {
        // Home Assistant still has a button then, through the External URL
        mockPolicy({
          methods: [
            {
              ...pocketId,
              provider_id: "homeassistant",
              name: "Home Assistant",
              supports_remote_app: supportsRemoteApp,
            },
          ],
          auto_launch_provider_id: "homeassistant",
        });
        mocks.serverInfo.value = {
          homeassistant_addon: false,
          server_id: "server-id",
          external_url: "https://music.example.com",
        };

        const wrapper = await open();
        await letTimePass();

        expect(wrapper.text()).toContain("Sign in with Home Assistant");
        expect(mocks.startAuthorization).not.toHaveBeenCalled();
      },
    );
  });
});
