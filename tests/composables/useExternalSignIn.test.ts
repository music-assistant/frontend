import {
  type ExternalSignInOptions,
  HOME_ASSISTANT_PROVIDER_ID,
  useExternalSignIn,
} from "@/composables/useExternalSignIn";
import type { ExternalLoginResult } from "@/helpers/external_login";
import type { MusicAssistantApi } from "@/plugins/api";
import type { AuthProvider } from "@/plugins/api/interfaces";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { user } from "../fixtures/user";
import { withSetup } from "./withSetup";

const mocks = vi.hoisted(() => ({
  authenticateWithToken: vi.fn<MusicAssistantApi["authenticateWithToken"]>(),
  claimHomeAssistantMainWindow: vi.fn(),
  exchangeAuthCode: vi.fn<MusicAssistantApi["exchangeAuthCode"]>(),
  sendCommand: vi.fn(),
  startAuthorization: vi.fn<MusicAssistantApi["startAuthorization"]>(),
}));

vi.mock("@/plugins/api", () => ({
  api: {
    authenticateWithToken: mocks.authenticateWithToken,
    exchangeAuthCode: mocks.exchangeAuthCode,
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

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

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
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the sign-in methods", () => {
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

      expect(mocks.startAuthorization).toHaveBeenCalledWith(
        provider.provider_id,
        window.location.href,
        undefined,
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

  it("doesn't send the code when the server can't be reached", async () => {
    const { options, signIn } = setup();
    options.connect.mockResolvedValue(false);

    await signIn.completeExternalLogin(returned);

    expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
    expect(options.onRefused).not.toHaveBeenCalled();
    expect(options.isAuthenticating.value).toBe(false);
  });
});
