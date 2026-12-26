import {
  type ExternalSignInOptions,
  HOME_ASSISTANT_PROVIDER_ID,
  useExternalSignIn,
} from "@/composables/useExternalSignIn";
import type { ExternalLoginResult } from "@/helpers/external_login";
import { createCodeChallenge } from "@/helpers/pkce";
import type { MusicAssistantApi } from "@/plugins/api";
import type {
  AuthorizationStart,
  AuthProvider,
} from "@/plugins/api/interfaces";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { user } from "../fixtures/user";
import { withSetup } from "./withSetup";

const mocks = vi.hoisted(() => ({
  authenticateWithToken: vi.fn<MusicAssistantApi["authenticateWithToken"]>(),
  claimHomeAssistantMainWindow: vi.fn(),
  exchangeAuthCode: vi.fn<MusicAssistantApi["exchangeAuthCode"]>(),
  getSignInOptions: vi.fn<MusicAssistantApi["getSignInOptions"]>(),
  routerReplace: vi.fn(),
  sendCommand: vi.fn(),
  startAuthorization: vi.fn<MusicAssistantApi["startAuthorization"]>(),
}));

vi.mock("@/plugins/api", () => ({
  api: {
    authenticateWithToken: mocks.authenticateWithToken,
    exchangeAuthCode: mocks.exchangeAuthCode,
    getSignInOptions: mocks.getSignInOptions,
    sendCommand: mocks.sendCommand,
    serverInfo: { value: { server_id: "server-id" } },
    startAuthorization: mocks.startAuthorization,
  },
}));

vi.mock("@/plugins/remote", () => ({
  remoteConnectionManager: { currentRemoteId: { value: null } },
}));

vi.mock("@/helpers/embedded", () => ({
  claimHomeAssistantMainWindow: mocks.claimHomeAssistantMainWindow,
}));

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({ replace: mocks.routerReplace }),
}));

const PORTAL = "https://app.music-assistant.io";
const REMOTE_ID = "ABCDEFGH1234512345ABCDEFGH";

const homeAssistant = {
  provider_id: HOME_ASSISTANT_PROVIDER_ID,
  requires_redirect: true,
} as AuthProvider;
const otherProvider = {
  provider_id: "oidc--1",
  requires_redirect: true,
} as AuthProvider;

const returned: ExternalLoginResult = {
  state: "the-state",
  code: "the-code",
  pending: {
    verifier: "the-verifier",
    remoteId: REMOTE_ID,
    returnPath: "/",
    createdAt: 0,
  },
};

const returnedDirectly: ExternalLoginResult = {
  state: "the-state",
  code: "the-code",
  pending: {
    verifier: "the-verifier",
    returnPath: "/?onboard=true#/albums?search=abba",
    createdAt: 0,
  },
};

function setLocation(url: string) {
  // setURL, as replaceState can not change the origin
  (
    window as unknown as { happyDOM: { setURL(url: string): void } }
  ).happyDOM.setURL(url);
}

function setup() {
  const options = {
    isRemoteConnection: ref(false),
    isAuthenticating: ref(false),
    loginError: ref<string | null>(null),
    connectionStatusMessage: ref(""),
    connect: vi.fn<ExternalSignInOptions["connect"]>().mockResolvedValue(true),
    onAuthenticated: vi.fn<ExternalSignInOptions["onAuthenticated"]>(),
    onRefused: vi
      .fn<ExternalSignInOptions["onRefused"]>()
      .mockResolvedValue(undefined),
  };
  const { result } = withSetup(() => useExternalSignIn(options));
  return { options, signIn: result };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSignInOptions.mockRejectedValue(new Error("Invalid command"));
  sessionStorage.clear();
  localStorage.clear();
  setLocation("http://localhost:3000/");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the sign-in methods", () => {
  const method = {
    provider_id: "oidc--1",
    provider_type: "oidc",
    name: "Pocket ID",
    icon: "pocket-id",
    requires_redirect: true,
    available: true,
    unavailable_reason: null,
    supports_remote_app: true,
  };

  it("follows the sign-in policy, with the methods that are available", async () => {
    mocks.getSignInOptions.mockResolvedValue({
      methods: [
        method,
        { ...method, provider_id: "oidc--2", available: false },
      ],
      password_enabled: false,
      auto_launch_provider_id: "oidc--1",
    });
    const { signIn } = setup();

    await signIn.fetchAuthProviders();

    // a server without the command is no news for the user
    expect(mocks.getSignInOptions).toHaveBeenCalledExactlyOnceWith({
      suppressGlobalError: true,
    });
    expect(mocks.sendCommand).not.toHaveBeenCalled();
    expect(signIn.signInMethods.value).toEqual([method]);
    expect(signIn.passwordEnabled.value).toBe(false);
    expect(signIn.autoLaunchProviderId.value).toBe("oidc--1");
  });

  it("offers passwords and opens nothing on a server without a policy", async () => {
    mocks.sendCommand.mockResolvedValue([otherProvider]);
    const { signIn } = setup();
    signIn.passwordEnabled.value = false;
    signIn.autoLaunchProviderId.value = "oidc--1";

    await signIn.fetchAuthProviders();

    expect(signIn.signInMethods.value).toEqual([otherProvider]);
    expect(signIn.passwordEnabled.value).toBe(true);
    expect(signIn.autoLaunchProviderId.value).toBeNull();
  });

  it("lists the methods of the server", async () => {
    mocks.sendCommand.mockResolvedValue([homeAssistant, otherProvider]);
    const { signIn } = setup();

    await signIn.fetchAuthProviders();

    expect(mocks.sendCommand).toHaveBeenCalledWith("auth/providers");
    expect(signIn.authProviders.value).toEqual([homeAssistant, otherProvider]);
    expect(signIn.hasHomeAssistantAuth.value).toBe(true);
  });

  it("lists none when the server refuses to tell", async () => {
    mocks.sendCommand.mockRejectedValue(new Error("Authentication required"));
    const { signIn } = setup();
    signIn.authProviders.value = [homeAssistant];

    await signIn.fetchAuthProviders();

    expect(signIn.authProviders.value).toEqual([]);
    expect(signIn.hasHomeAssistantAuth.value).toBe(false);
  });

  it.each([
    { supportsRemoteApp: true, origin: PORTAL, offered: true },
    { supportsRemoteApp: false, origin: PORTAL, offered: false },
    {
      supportsRemoteApp: true,
      origin: "https://music.example.com",
      offered: false,
    },
  ])(
    "offers an identity provider over Remote Access when it can return to the app ($supportsRemoteApp, $origin)",
    ({ supportsRemoteApp, origin, offered }) => {
      setLocation(`${origin}/`);
      const { options, signIn } = setup();
      options.isRemoteConnection.value = true;
      const provider = {
        ...otherProvider,
        supports_remote_app: supportsRemoteApp,
      };
      signIn.authProviders.value = [provider];

      expect(signIn.signInMethods.value).toEqual(offered ? [provider] : []);
    },
  );
});

describe("starting a sign-in", () => {
  it.each([
    { provider: homeAssistant, claims: 1 },
    { provider: otherProvider, claims: 0 },
  ])(
    "redirects to the identity provider of $provider.provider_id",
    async ({ provider, claims }) => {
      const replace = vi
        .spyOn(window.location, "replace")
        .mockImplementation(() => {});
      mocks.startAuthorization.mockResolvedValue({
        authorization_url: "https://id.example.com/authorize",
      });
      const { signIn } = setup();
      signIn.authProviders.value = [homeAssistant, otherProvider];

      await signIn.startExternalLogin(provider.provider_id);

      expect(mocks.startAuthorization.mock.calls[0][0]).toBe(
        provider.provider_id,
      );
      expect(replace).toHaveBeenCalledWith("https://id.example.com/authorize");
      expect(mocks.claimHomeAssistantMainWindow).toHaveBeenCalledTimes(claims);
    },
  );

  it("refuses an address that isn't http or https", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const replace = vi
      .spyOn(window.location, "replace")
      .mockImplementation(() => {});
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: "javascript:alert(1)",
    });
    const { options, signIn } = setup();

    await signIn.startExternalLogin(HOME_ASSISTANT_PROVIDER_ID);

    expect(replace).not.toHaveBeenCalled();
    expect(options.loginError.value).toBe("Invalid response from server");
    expect(options.isAuthenticating.value).toBe(false);
  });
});

describe("cancelling a started sign-in", () => {
  let stop: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    stop = vi.fn();
    vi.stubGlobal("stop", stop);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    { answer: "starts", settle: "resolve" },
    { answer: "fails", settle: "reject" },
  ] as const)(
    "stays on the page when the server $answer it afterwards",
    async ({ settle }) => {
      const replace = vi
        .spyOn(window.location, "replace")
        .mockImplementation(() => {});
      const answer = Promise.withResolvers<AuthorizationStart>();
      mocks.startAuthorization.mockReturnValue(answer.promise);
      const { options, signIn } = setup();
      const started = signIn.startExternalLogin(otherProvider.provider_id);

      signIn.cancelExternalLogin();
      expect(options.isAuthenticating.value).toBe(false);
      expect(signIn.startedProviderId.value).toBeNull();
      if (settle === "reject") answer.reject(new Error("Too late"));
      else {
        answer.resolve({
          authorization_url: "https://id.example.com/authorize",
          state: "the-state",
        });
      }
      await started;

      expect(replace).not.toHaveBeenCalled();
      expect(sessionStorage.length).toBe(0);
      expect(options.loginError.value).toBeNull();
    },
  );

  it("stops the browser on its way to the identity provider", async () => {
    vi.spyOn(window.location, "replace").mockImplementation(() => {});
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: "https://id.example.com/authorize",
    });
    const { signIn } = setup();
    await signIn.startExternalLogin(otherProvider.provider_id);
    expect(stop).not.toHaveBeenCalled();

    signIn.cancelExternalLogin();

    expect(stop).toHaveBeenCalledOnce();
  });
});

describe("a sign-in the server doesn't start", () => {
  it.each([
    {
      reason: "translated when the app knows it",
      translation_key: "idp_unreachable",
      message:
        "The identity provider is not available right now. Please try again later.",
    },
    {
      reason: "as the server gives it when the app doesn't",
      translation_key: "something_new",
      message: "The reason in English",
    },
    {
      reason: "as the server gives it without a key",
      translation_key: undefined,
      message: "The reason in English",
    },
  ])("shows the reason $reason", async ({ translation_key, message }) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: null,
      error: "The reason in English",
      translation_key,
    });
    const { options, signIn } = setup();

    await signIn.startExternalLogin(otherProvider.provider_id);

    expect(options.loginError.value).toBe(message);
    expect(signIn.startedProviderId.value).toBeNull();
  });
});

describe("starting a sign-in on a direct connection", () => {
  const PENDING_KEY = "ma.external_login.the-state";

  beforeEach(() => {
    vi.spyOn(window.location, "replace").mockImplementation(() => {});
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: "https://id.example.com/authorize",
      state: "the-state",
    });
  });

  it.each([homeAssistant, otherProvider])(
    "returns to this page with a one-time code for $provider_id",
    async ({ provider_id }) => {
      setLocation(
        "https://music.example.com/ma/?code=old&onboard=true#/albums",
      );
      const { signIn } = setup();

      await signIn.startExternalLogin(provider_id);

      const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY)!);
      expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
        provider_id,
        "https://music.example.com/ma/",
        {
          code_challenge: createCodeChallenge(pending.verifier),
          redirect_target: "server",
        },
      );
      expect(pending.returnPath).toBe("/ma/?onboard=true#/albums");
      expect(pending).not.toHaveProperty("remoteId");
    },
  );

  it.each([homeAssistant, otherProvider])(
    "returns with a one-time code for $provider_id to a plain http page, which has no crypto.subtle",
    async ({ provider_id }) => {
      vi.spyOn(crypto, "subtle", "get").mockReturnValue(
        undefined as unknown as SubtleCrypto,
      );
      setLocation("http://music.example.com:8095/#/albums");
      const { options, signIn } = setup();

      await signIn.startExternalLogin(provider_id);

      expect(options.loginError.value).toBeNull();
      const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY)!);
      expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
        provider_id,
        "http://music.example.com:8095/",
        {
          code_challenge: createCodeChallenge(pending.verifier),
          redirect_target: "server",
        },
      );
    },
  );

  it("keeps the token flow on a page of another scheme", async () => {
    setLocation("tauri://localhost/#/albums");
    const { signIn } = setup();

    await signIn.startExternalLogin(otherProvider.provider_id);

    expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
      otherProvider.provider_id,
      "tauri://localhost/#/albums",
      undefined,
    );
  });

  it.each([homeAssistant, otherProvider])(
    "sends no challenge for $provider_id over Remote Access without a return to the remote app",
    async ({ provider_id }) => {
      setLocation("https://music.example.com/?remote=1");
      const { options, signIn } = setup();
      options.isRemoteConnection.value = true;

      await signIn.startExternalLogin(provider_id);

      expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
        provider_id,
        "https://music.example.com/?remote=1",
        undefined,
      );
    },
  );
});

describe("a sign-in that fails to start without a reason", () => {
  it.each([
    {
      provider: homeAssistant,
      message: "Failed to start Home Assistant authentication.",
    },
    {
      provider: otherProvider,
      message: "Couldn't start the sign-in. Please try again.",
    },
  ])(
    "names no other method for $provider.provider_id",
    async ({ provider, message }) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.startAuthorization.mockRejectedValue("timed out");
      const { options, signIn } = setup();

      await signIn.startExternalLogin(provider.provider_id);

      expect(options.loginError.value).toBe(message);
      expect(signIn.startedProviderId.value).toBeNull();
    },
  );
});

describe("completing a sign-in", () => {
  it("exchanges the returned code on the server it was started on", async () => {
    const signedInUser = user({ username: "marcel" });
    mocks.exchangeAuthCode.mockResolvedValue({
      success: true,
      access_token: "the-token",
    });
    mocks.authenticateWithToken.mockResolvedValue({ user: signedInUser });
    const { options, signIn } = setup();

    await signIn.completeExternalLogin(returned);

    expect(options.connect).toHaveBeenCalledWith(REMOTE_ID);
    expect(mocks.exchangeAuthCode).toHaveBeenCalledWith(
      "the-state",
      "the-code",
      "the-verifier",
    );
    expect(options.onAuthenticated).toHaveBeenCalledWith({
      token: "the-token",
      user: signedInUser,
    });
    expect(options.onRefused).not.toHaveBeenCalled();
    expect(mocks.routerReplace).not.toHaveBeenCalled();
  });

  it("goes back to the page of a sign-in on a direct connection", async () => {
    mocks.exchangeAuthCode.mockResolvedValue({
      success: true,
      access_token: "the-token",
    });
    mocks.authenticateWithToken.mockResolvedValue({ user: user() });
    const { options, signIn } = setup();
    // a guest session of this tab only ends once the app has the new token
    options.onAuthenticated.mockImplementation(() =>
      expect(mocks.routerReplace).not.toHaveBeenCalled(),
    );

    await signIn.completeExternalLogin(returnedDirectly);

    expect(options.connect).toHaveBeenCalledWith(undefined);
    expect(options.onAuthenticated).toHaveBeenCalledOnce();
    expect(options.onRefused).not.toHaveBeenCalled();
    expect(mocks.routerReplace).toHaveBeenCalledExactlyOnceWith(
      "/albums?search=abba",
    );
    expect(window.location.search).toBe("?onboard=true");
  });

  it("goes back to the page of a refused sign-in on a direct connection", async () => {
    const { options, signIn } = setup();
    // the address already says which login page to show
    options.onRefused.mockImplementation(async () =>
      expect(window.location.search).toBe("?onboard=true"),
    );

    await signIn.completeExternalLogin({
      state: returnedDirectly.state,
      pending: returnedDirectly.pending,
      error: "access_denied",
      errorDescription: "Not allowed",
    });

    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(options.onRefused).toHaveBeenCalledWith(new Error("Not allowed"));
    expect(mocks.routerReplace).toHaveBeenCalledWith("/albums?search=abba");
  });

  it("translates why a sign-in was refused when the app knows it", async () => {
    const { options, signIn } = setup();

    await signIn.completeExternalLogin({
      state: returnedDirectly.state,
      pending: returnedDirectly.pending,
      error: "idp_refused",
      errorDescription: "The identity provider refused the sign-in",
    });

    expect(options.onRefused).toHaveBeenCalledWith(
      new Error(
        "The sign-in was cancelled or refused at the identity provider.",
      ),
    );
  });

  it("refuses a state the server doesn't know", async () => {
    mocks.exchangeAuthCode.mockResolvedValue({
      success: false,
      error: "Unknown state",
    });
    const { options, signIn } = setup();

    await signIn.completeExternalLogin(returned);

    expect(options.onRefused).toHaveBeenCalledWith(new Error("Unknown state"));
    expect(mocks.authenticateWithToken).not.toHaveBeenCalled();
    expect(options.onAuthenticated).not.toHaveBeenCalled();
  });

  it("translates why the server refused the code", async () => {
    mocks.exchangeAuthCode.mockResolvedValue({
      success: false,
      error: "This sign-in is invalid or has expired",
      translation_key: "sign_in_expired",
    });
    const { options, signIn } = setup();

    await signIn.completeExternalLogin(returned);

    expect(options.onRefused).toHaveBeenCalledWith(
      new Error(
        "This sign-in has expired or was already used. Please sign in again.",
      ),
    );
  });

  it("doesn't send the code when the server can't be reached", async () => {
    const { options, signIn } = setup();
    options.connect.mockResolvedValue(false);

    await signIn.completeExternalLogin(returned);

    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(options.onRefused).not.toHaveBeenCalled();
    expect(options.isAuthenticating.value).toBe(false);
  });
});
