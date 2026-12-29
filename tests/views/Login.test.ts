import Login from "@/views/Login.vue";
import type { MusicAssistantApi } from "@/plugins/api";
import { UserRole } from "@/plugins/api/interfaces";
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
import { HA_MAIN_WINDOW_NAME } from "@/helpers/embedded";
import { saveRemoteSignIn, takeRemoteSignIn } from "@/helpers/external_login";
import { isKnownServer, rememberKnownServer } from "@/helpers/known_servers";
import { createCodeChallenge } from "@/helpers/pkce";
import { user } from "../fixtures/user";

const mocks = vi.hoisted(() => ({
  api: { baseUrl: "", isRemoteConnection: { value: false } },
  apiDisconnect: vi.fn<MusicAssistantApi["disconnect"]>(),
  apiState: { value: "disconnected" as string },
  authenticateWithToken: vi.fn<MusicAssistantApi["authenticateWithToken"]>(),
  clearAuth: vi.fn(),
  clearGuestSession: vi.fn(),
  connectRemote: vi.fn(),
  currentRemoteId: { value: null as string | null },
  disconnectRemote: vi.fn(),
  endRejectedGuestSession: vi.fn(),
  exchangeAuthCode: vi.fn<MusicAssistantApi["exchangeAuthCode"]>(),
  getCurrentUserInfo: vi.fn<MusicAssistantApi["getCurrentUserInfo"]>(),
  getPersistentToken: vi.fn(),
  getToken: vi.fn(),
  getTokenFor: vi.fn(),
  getStoredRemoteId: vi.fn(),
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
  setToken: vi.fn(),
  startAuthorization: vi.fn<MusicAssistantApi["startAuthorization"]>(),
}));

vi.mock("@/plugins/api", async () => {
  // Login.vue watches api.state, so the mock has to carry a real ref:
  // assignments to a plain { value } would never reach the watcher.
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  mocks.apiState = ref(mocks.apiState.value);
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
      disconnect: mocks.apiDisconnect,
      exchangeAuthCode: mocks.exchangeAuthCode,
      getCurrentUserInfo: mocks.getCurrentUserInfo,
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
    isDashboardViewer: () => false,
    isGuestAccessSession: () =>
      sessionStorage.getItem("ma_guest_access_token") !== null,
    leaveGuestSession: mocks.leaveGuestSession,
    returnToFullApp: mocks.returnToFullApp,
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

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({
    t: (_key: string, fallback: string) => fallback,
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

const layoutStub = { template: "<div><slot /></div>" };
const buttonStub = {
  emits: ["click"],
  template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
};
const textFieldStub = {
  props: ["modelValue"],
  emits: ["update:modelValue"],
  template:
    '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
};

function mountLogin(attrs: Record<string, unknown> = {}): VueWrapper {
  return mount(Login, {
    attrs,
    global: {
      mocks: {
        $t: (_key: string, fallback: string) => fallback,
      },
      stubs: {
        VAlert: layoutStub,
        VApp: layoutStub,
        VBtn: buttonStub,
        VCard: layoutStub,
        VCardText: layoutStub,
        VCardTitle: layoutStub,
        VChip: layoutStub,
        VCol: layoutStub,
        VContainer: layoutStub,
        VDialog: layoutStub,
        VIcon: layoutStub,
        VMain: layoutStub,
        VProgressCircular: true,
        VRow: layoutStub,
        VTextField: textFieldStub,
      },
    },
  });
}

function buttonWithText(wrapper: VueWrapper, text: string) {
  return wrapper.findAll("button").find((button) => button.text() === text);
}

function setLocation(query: string, origin = "http://localhost:3000") {
  // setURL, as replaceState can not change the origin
  (
    window as unknown as { happyDOM: { setURL(url: string): void } }
  ).happyDOM.setURL(`${origin}/${query}`);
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
  vi.stubGlobal("localStorage", new StorageMock());
  vi.stubGlobal("sessionStorage", new StorageMock());
  setLocation("");
  vi.clearAllMocks();
  vi.useRealTimers();
  mocks.apiState.value = "disconnected";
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
    expect(wrapper.get(".text-h6").text()).toBe("Couldn't join the party");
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
    expect(wrapper.get(".text-h6").text()).toBe("Couldn't join the party");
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
    mocks.sendCommand.mockImplementation((command: string) =>
      Promise.resolve(
        command === "auth/providers" ? [{ provider_id: "homeassistant" }] : [],
      ),
    );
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
      mocks.sendCommand.mockResolvedValue([
        {
          provider_id: "homeassistant",
          requires_redirect: true,
          supports_remote_app: canReturnToApp,
        },
      ]);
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
      // the challenge is made outside the queue that flushPromises waits for
      await vi.waitFor(() => expect(replaceLocation).toHaveBeenCalledOnce());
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

  function mockProviders(supportsRemoteApp?: boolean) {
    mocks.sendCommand.mockImplementation((command: string) =>
      Promise.resolve(
        command === "auth/providers"
          ? [
              {
                provider_id: "homeassistant",
                supports_remote_app: supportsRemoteApp,
              },
            ]
          : [],
      ),
    );
  }

  function savePending() {
    sessionStorage.setItem(
      pendingKey,
      JSON.stringify({
        verifier,
        remoteId,
        returnPath: "/",
        createdAt: Date.now(),
      }),
    );
  }

  async function clickHomeAssistant(wrapper: VueWrapper) {
    const button = wrapper
      .findAll("button")
      .find((b) => b.text().includes("Sign in with Home Assistant"));
    await button!.trigger("click");
    // the challenge comes from crypto.subtle, which flushPromises doesn't wait for
    await vi.waitFor(() => expect(mocks.startAuthorization).toHaveBeenCalled());
    await flushPromises();
  }

  function passwordError(wrapper: VueWrapper) {
    return wrapper
      .find('input[placeholder="Enter your password"]')
      .attributes("error-messages");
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
      await createCodeChallenge(pending.verifier),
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
    expect(sessionStorage.length).toBe(0);
    expect(replaceLocation).toHaveBeenCalledWith(authorizationUrl);
  });

  it("returns to the server when only an External URL allows it", async () => {
    mockProviders(undefined);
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
    expect(sessionStorage.length).toBe(0);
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
    expect(passwordError(wrapper)).toBe(
      "This sign-in is invalid or has expired",
    );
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
    expect(passwordError(wrapper)).toBe("Not allowed");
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
    mocks.sendCommand.mockImplementation((command: string) =>
      Promise.resolve(
        command === "auth/providers"
          ? [{ provider_id: "homeassistant" }]
          : { success: true, access_token: "guest-token" },
      ),
    );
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
    mocks.sendCommand.mockReturnValue(new Promise(() => {}));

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
      autocomplete: "username",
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
