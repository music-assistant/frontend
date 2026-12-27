import { useLinkSignIn } from "@/composables/useLinkSignIn";
import {
  type ExternalLoginResult,
  keepReturnedLink,
  savePendingExternalLogin,
  takeExternalLoginReturn,
  takeRemoteSignIn,
  takeReturnedLink,
} from "@/helpers/external_login";
import { createCodeChallenge } from "@/helpers/pkce";
import { api, ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
import type { AuthProvider } from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withSetup } from "./withSetup";

const mocks = vi.hoisted(() => ({
  exchangeAuthCode: vi.fn<MusicAssistantApi["exchangeAuthCode"]>(),
  getAuthProviders: vi.fn<MusicAssistantApi["getAuthProviders"]>(),
  startAuthorization: vi.fn<MusicAssistantApi["startAuthorization"]>(),
  store: { isIngressSession: false },
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api: {
    exchangeAuthCode: mocks.exchangeAuthCode,
    getAuthProviders: mocks.getAuthProviders,
    isRemoteConnection: { value: false },
    startAuthorization: mocks.startAuthorization,
  },
}));
vi.mock("@/plugins/remote", () => ({
  remoteConnectionManager: { currentRemoteId: { value: "the-remote-id" } },
}));
vi.mock("@/plugins/store", () => ({ store: mocks.store }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-router", () => ({ useRouter: () => ({}) }));
vi.mock("vue-sonner", () => ({ toast: mocks.toast }));

const PORTAL = "https://app.music-assistant.io";
const SECURITY_PAGE = "#/settings/profile/security";
const STATE = "the-state";

const password = {
  provider_id: "builtin",
  requires_redirect: false,
} as AuthProvider;
const homeAssistant = {
  provider_id: "homeassistant",
  requires_redirect: true,
  supports_remote_app: true,
} as AuthProvider;
const otherProvider = {
  provider_id: "oidc--1",
  requires_redirect: true,
  supports_remote_app: true,
} as AuthProvider;

const returned = {
  state: STATE,
  code: "the-code",
  pending: {
    verifier: "the-verifier",
    returnPath: `/${SECURITY_PAGE}`,
    createdAt: Date.now(),
    purpose: "link",
  },
} satisfies ExternalLoginResult;

// a leaked listener would take the sign-ins of a later test
enableAutoUnmount(afterEach);

function setLocation(url: string) {
  // setURL, as replaceState can not change the origin
  (
    window as unknown as { happyDOM: { setURL(url: string): void } }
  ).happyDOM.setURL(url);
}

async function setup() {
  const onLinked = vi.fn();
  const { result } = withSetup(() => useLinkSignIn(onLinked));
  await flushPromises();
  return { link: result, onLinked };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  sessionStorage.clear();
  localStorage.clear();
  takeReturnedLink();
  mocks.store.isIngressSession = false;
  api.isRemoteConnection.value = false;
  mocks.getAuthProviders.mockResolvedValue([
    password,
    homeAssistant,
    otherProvider,
  ]);
  setLocation(`https://music.example.com/${SECURITY_PAGE}`);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the methods to link with", () => {
  it("offers every method that redirects on a direct connection", async () => {
    const { link } = await setup();

    expect(link.linkMethods.value).toEqual([homeAssistant, otherProvider]);
    expect(link.needsOtherAddress.value).toBe(false);
  });

  it("offers every method on a plain http page, which has no crypto.subtle", async () => {
    vi.spyOn(crypto, "subtle", "get").mockReturnValue(
      undefined as unknown as SubtleCrypto,
    );
    setLocation(`http://music.example.com:8095/${SECURITY_PAGE}`);

    const { link } = await setup();

    expect(link.linkMethods.value).toEqual([homeAssistant, otherProvider]);
    expect(link.needsOtherAddress.value).toBe(false);
  });

  it("offers none on a page of another scheme", async () => {
    setLocation(`tauri://localhost/${SECURITY_PAGE}`);

    const { link } = await setup();

    expect(link.linkMethods.value).toEqual([]);
    expect(link.needsOtherAddress.value).toBe(true);
  });

  it("offers none over Ingress", async () => {
    mocks.store.isIngressSession = true;

    const { link } = await setup();

    expect(link.linkMethods.value).toEqual([]);
    expect(link.needsOtherAddress.value).toBe(true);
  });

  it("offers every method that can return to the remote app", async () => {
    api.isRemoteConnection.value = true;
    mocks.getAuthProviders.mockResolvedValue([
      homeAssistant,
      otherProvider,
      { ...otherProvider, provider_id: "oidc--2", supports_remote_app: false },
    ]);
    setLocation(`${PORTAL}/${SECURITY_PAGE}`);

    const { link } = await setup();

    expect(link.linkMethods.value).toEqual([homeAssistant, otherProvider]);
  });

  it.each([
    { reason: "on another origin", origin: "https://music.example.com" },
    {
      reason: "when no method can return to the app",
      origin: PORTAL,
      supportsRemoteApp: false,
    },
  ])(
    "offers none over Remote Access $reason",
    async ({ origin, supportsRemoteApp = true }) => {
      api.isRemoteConnection.value = true;
      mocks.getAuthProviders.mockResolvedValue([
        { ...homeAssistant, supports_remote_app: supportsRemoteApp },
        { ...otherProvider, supports_remote_app: supportsRemoteApp },
      ]);
      setLocation(`${origin}/${SECURITY_PAGE}`);

      const { link } = await setup();

      expect(link.linkMethods.value).toEqual([]);
    },
  );

  it("asks for no other address on a server without a method to link with", async () => {
    mocks.store.isIngressSession = true;
    mocks.getAuthProviders.mockResolvedValue([password]);

    const { link } = await setup();

    expect(link.needsOtherAddress.value).toBe(false);
  });
});

describe("starting a link", () => {
  let replace: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: "https://id.example.com/authorize",
      state: STATE,
    });
  });

  function pendingLink() {
    return JSON.parse(
      sessionStorage.getItem(`ma.external_login.${STATE}`) ?? "null",
    );
  }

  it.each([homeAssistant, otherProvider])(
    "returns to this page on a direct connection for $provider_id",
    async ({ provider_id }) => {
      const { link } = await setup();

      await link.startLink(provider_id);

      const pending = pendingLink();
      expect(mocks.startAuthorization).toHaveBeenCalledExactlyOnceWith(
        provider_id,
        "https://music.example.com/",
        {
          code_challenge: createCodeChallenge(pending.verifier),
          redirect_target: "server",
          purpose: "link",
        },
      );
      expect(pending).toMatchObject({
        purpose: "link",
        returnPath: `/${SECURITY_PAGE}`,
      });
      expect(pending).not.toHaveProperty("remoteId");
      expect(replace).toHaveBeenCalledWith("https://id.example.com/authorize");
    },
  );

  it.each([homeAssistant, otherProvider])(
    "returns to the remote app over Remote Access for $provider_id",
    async ({ provider_id }) => {
      api.isRemoteConnection.value = true;
      setLocation(`${PORTAL}/${SECURITY_PAGE}`);
      const { link } = await setup();

      await link.startLink(provider_id);

      expect(mocks.startAuthorization.mock.calls[0][2]).toMatchObject({
        redirect_target: "app",
        purpose: "link",
      });
      expect(pendingLink()).toMatchObject({
        purpose: "link",
        remoteId: "the-remote-id",
      });
      // only a sign-in is remembered for a login token to return
      expect(takeRemoteSignIn()).toBeNull();
    },
  );

  it("shows why the server doesn't start it", async () => {
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: null,
      error: "This sign-in needs an External URL that starts with https",
    });
    const { link } = await setup();

    await link.startLink(otherProvider.provider_id);

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "This sign-in needs an External URL that starts with https",
    );
    expect(link.startedProviderId.value).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("translates the reason when the app knows it", async () => {
    mocks.startAuthorization.mockResolvedValue({
      authorization_url: null,
      error: "The identity provider is not available right now",
      translation_key: "idp_unreachable",
    });
    const { link } = await setup();

    await link.startLink(otherProvider.provider_id);

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "The identity provider is not available right now. Please try again later.",
    );
  });

  it("leaves the message of a failed command to the api", async () => {
    mocks.startAuthorization.mockRejectedValue(
      new ApiCommandError("Too many sign-ins", 1),
    );
    const { link } = await setup();

    await link.startLink(otherProvider.provider_id);

    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(link.startedProviderId.value).toBeNull();
  });
});

describe("completing a link", () => {
  it("exchanges the code of a link that returned", async () => {
    mocks.exchangeAuthCode.mockResolvedValue({ success: true });
    keepReturnedLink(returned);

    const { onLinked } = await setup();

    expect(mocks.exchangeAuthCode).toHaveBeenCalledExactlyOnceWith(
      STATE,
      "the-code",
      "the-verifier",
    );
    expect(onLinked).toHaveBeenCalledOnce();
    expect(mocks.toast.success).toHaveBeenCalledWith(
      "auth.linked_sign_ins.linked",
    );
  });

  it("shows why the server refused it", async () => {
    mocks.exchangeAuthCode.mockResolvedValue({
      success: false,
      error: "This sign-in is already linked to another user.",
    });
    keepReturnedLink(returned);

    const { onLinked } = await setup();

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "This sign-in is already linked to another user.",
    );
    expect(onLinked).not.toHaveBeenCalled();
  });

  it("translates why the server refused it", async () => {
    mocks.exchangeAuthCode.mockResolvedValue({
      success: false,
      error: "This sign-in is invalid or has expired",
      translation_key: "sign_in_expired",
    });
    keepReturnedLink(returned);

    await setup();

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "This sign-in has expired or was already used. Please sign in again.",
    );
  });

  it.each([
    { error: "access_denied", message: "Not allowed" },
    {
      error: "idp_refused",
      message: "The sign-in was cancelled or refused at the identity provider.",
    },
  ])(
    "shows why the identity provider refused it for $error",
    async ({ error, message }) => {
      keepReturnedLink({
        state: STATE,
        pending: returned.pending,
        error,
        errorDescription: "Not allowed",
      });

      await setup();

      expect(mocks.exchangeAuthCode).not.toHaveBeenCalled();
      expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(message);
    },
  );

  it("shows a sentence when the identity provider gives no description", async () => {
    savePendingExternalLogin(STATE, returned.pending);
    setLocation(`${PORTAL}/?error=access_denied&state=${STATE}`);
    keepReturnedLink(takeExternalLoginReturn()!);

    await setup();

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "The sign-in was cancelled or refused at the identity provider.",
    );
  });

  it("completes a link that finished in another tab, and no other sign-in", async () => {
    mocks.exchangeAuthCode.mockResolvedValue({ success: true });
    const { onLinked } = await setup();
    savePendingExternalLogin("a-sign-in", {
      ...returned.pending,
      purpose: undefined,
    });
    savePendingExternalLogin(STATE, returned.pending);

    const callbackPage = new BroadcastChannel("ma-external-login");
    for (const state of ["a-sign-in", STATE]) {
      callbackPage.postMessage({
        type: "ma-external-login",
        state,
        code: "the-code",
      });
    }
    await vi.waitFor(() => expect(onLinked).toHaveBeenCalled());
    callbackPage.close();

    expect(mocks.exchangeAuthCode).toHaveBeenCalledExactlyOnceWith(
      STATE,
      "the-code",
      "the-verifier",
    );
  });
});
