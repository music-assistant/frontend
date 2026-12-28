import { ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
import {
  type AuthPolicy,
  AuthProviderType,
  EventType,
  type ProviderInstance,
  ProviderType,
  Scope,
  type ServerInfoMessage,
  type SignInMethod,
} from "@/plugins/api/interfaces";
import SignInMethodsSettings from "@/views/settings/SignInMethodsSettings.vue";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authPolicy, withoutLinkedAdmin } from "../../fixtures/auth_policy";
import { passkeyMethod, signInMethod } from "../../fixtures/sign_in_methods";

const mocks = vi.hoisted(() => ({
  copyToClipboard: vi.fn<(text: string) => Promise<boolean>>(),
  currentRemoteId: { value: null as string | null },
  getAuthPolicy: vi.fn<MusicAssistantApi["getAuthPolicy"]>(),
  getPasskeyAddresses: vi.fn<MusicAssistantApi["getPasskeyAddresses"]>(),
  getSignInOptions: vi.fn<MusicAssistantApi["getSignInOptions"]>(),
  hasScope: vi.fn<(scope: Scope) => boolean>(),
  providers: {} as Record<string, Pick<ProviderInstance, "type">>,
  serverInfo: {
    value: undefined as
      | Pick<ServerInfoMessage, "homeassistant_addon" | "internal_url">
      | undefined,
  },
  subscribe: vi.fn<MusicAssistantApi["subscribe"]>(),
  toast: { success: vi.fn(), error: vi.fn() },
  unsubscribe: vi.fn(),
  updateAuthPolicy: vi.fn<MusicAssistantApi["updateAuthPolicy"]>(),
}));

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api: {
    getAuthPolicy: mocks.getAuthPolicy,
    getPasskeyAddresses: mocks.getPasskeyAddresses,
    getSignInOptions: mocks.getSignInOptions,
    get providers() {
      return mocks.providers;
    },
    serverInfo: mocks.serverInfo,
    subscribe: mocks.subscribe,
    updateAuthPolicy: mocks.updateAuthPolicy,
  },
}));
vi.mock("@/plugins/remote/connection-manager", () => ({
  remoteConnectionManager: { currentRemoteId: mocks.currentRemoteId },
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: mocks.hasScope },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("@/helpers/utils", () => ({ copyToClipboard: mocks.copyToClipboard }));
vi.mock("vue-sonner", () => ({ toast: mocks.toast }));

const INSUFFICIENT_PERMISSIONS_ERROR_CODE = 22;
const NONE = "none";

const CARD = '[data-testid="sign-in-policy"]';
const LOGIN_PAGE = '[data-testid="sign-in-policy-login-page"]';
const SERVER_ADDRESS = "http://192.168.1.10:8095";
const REMOTE_ID = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LAUNCH_LABEL = '[data-testid="launch-label"]';
const LAUNCH_OPTION = '[data-testid="launch-option"]';

const homeAssistant = signInMethod({
  provider_id: "homeassistant",
  provider_type: AuthProviderType.HOME_ASSISTANT,
  name: "Home Assistant",
});
const directory = signInMethod({
  provider_id: "ldap--one",
  provider_type: "ldap",
  name: "Directory",
  requires_redirect: false,
});

const slotStub = { template: "<div><slot /></div>" };
// the select opens in a popper, so a plain stand-in shows its options
const SelectStub = {
  name: "Select",
  props: ["modelValue", "disabled"],
  emits: ["update:modelValue"],
  template: "<div><slot /></div>",
};

enableAutoUnmount(afterEach);

async function mountCard() {
  const wrapper = mount(SignInMethodsSettings, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        // the list of the providers, which has tests of its own
        ProviderListSettings: {
          template: '<div><slot /><slot name="leading" /></div>',
        },
        // the row of the account, which has tests of its own
        AccountSignInRow: true,
        Select: SelectStub,
        SelectTrigger: slotStub,
        SelectValue: {
          template: '<span data-testid="launch-label"><slot /></span>',
        },
        SelectContent: slotStub,
        SelectItem: {
          props: ["value"],
          template:
            '<div data-testid="launch-option" :data-value="value"><slot /></div>',
        },
      },
    },
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountCard>>;

function serverHas(
  overrides: Partial<AuthPolicy>,
  methods: SignInMethod[] = [signInMethod()],
) {
  mocks.getAuthPolicy.mockResolvedValue(authPolicy(overrides));
  mocks.getSignInOptions.mockResolvedValue({
    methods,
    password_enabled: true,
    auto_launch_provider_id: null,
    passkey_rp_id: null,
  });
}

const launchSelect = (wrapper: Wrapper) => wrapper.findComponent(SelectStub);
const launchOptions = (wrapper: Wrapper) =>
  wrapper
    .findAll(LAUNCH_OPTION)
    .map((option) => [option.attributes("data-value"), option.text()]);

async function chooseLaunch(wrapper: Wrapper, value: string) {
  launchSelect(wrapper).vm.$emit("update:modelValue", value);
  await flushPromises();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mocks.hasScope.mockReturnValue(true);
  mocks.subscribe.mockReturnValue(mocks.unsubscribe);
  mocks.getPasskeyAddresses.mockResolvedValue([]);
  mocks.copyToClipboard.mockResolvedValue(true);
  mocks.currentRemoteId.value = null;
  mocks.providers = {};
  mocks.serverInfo.value = {
    homeassistant_addon: false,
    internal_url: SERVER_ADDRESS,
  };
  mocks.updateAuthPolicy.mockImplementation(async (enabled, providerId) =>
    authPolicy({
      password_login_enabled: enabled,
      auto_launch_provider_id: providerId,
    }),
  );
  serverHas({});
});

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("opening a sign-in method automatically", () => {
  it("offers none and the methods that sign in through the browser", async () => {
    serverHas({}, [homeAssistant, directory, signInMethod()]);

    const wrapper = await mountCard();

    expect(launchSelect(wrapper).props("modelValue")).toBe(NONE);
    expect(launchOptions(wrapper)).toEqual([
      [NONE, "settings.sign_in_methods.policy.auto_launch_none"],
      ["homeassistant", "Home Assistant"],
      ["oidc--one", "Example ID"],
    ]);
  });

  it("never offers to open a passkey by itself", async () => {
    serverHas({}, [
      { ...passkeyMethod, requires_redirect: true },
      signInMethod(),
    ]);

    const wrapper = await mountCard();

    expect(launchOptions(wrapper)).toEqual([
      [NONE, "settings.sign_in_methods.policy.auto_launch_none"],
      ["oidc--one", "Example ID"],
    ]);
  });

  it("leaves out a method that can not be used right now", async () => {
    const offline = signInMethod({ available: false });
    serverHas({}, [homeAssistant, offline]);

    const wrapper = await mountCard();

    expect(launchOptions(wrapper)).toEqual([
      [NONE, "settings.sign_in_methods.policy.auto_launch_none"],
      ["homeassistant", "Home Assistant"],
    ]);
  });

  it("shows that the chosen method can not be used right now", async () => {
    const offline = signInMethod({ available: false });
    serverHas({ auto_launch_provider_id: offline.provider_id }, [offline]);

    const wrapper = await mountCard();

    expect(wrapper.get(LAUNCH_LABEL).text()).toBe(
      "settings.sign_in_methods.policy.auto_launch_unavailable",
    );
  });

  it("is not offered without a method that signs in through the browser", async () => {
    serverHas({}, [directory]);

    const wrapper = await mountCard();

    expect(wrapper.find(CARD).exists()).toBe(false);
  });

  it("saves the chosen method, and null for none", async () => {
    const wrapper = await mountCard();

    await chooseLaunch(wrapper, "oidc--one");
    expect(mocks.updateAuthPolicy).toHaveBeenLastCalledWith(true, "oidc--one");
    expect(launchSelect(wrapper).props("modelValue")).toBe("oidc--one");

    await chooseLaunch(wrapper, NONE);
    expect(mocks.updateAuthPolicy).toHaveBeenLastCalledWith(true, null);
    expect(launchSelect(wrapper).props("modelValue")).toBe(NONE);
  });

  it.each([
    ["next to other methods", [signInMethod()]],
    ["without any other method", []],
  ])("keeps a method that is not loaded, %s", async (_case, methods) => {
    serverHas(
      { password_login_enabled: false, auto_launch_provider_id: "oidc--gone" },
      methods,
    );

    const wrapper = await mountCard();

    expect(launchSelect(wrapper).props("modelValue")).toBe("oidc--gone");
    expect(launchOptions(wrapper).at(-1)).toEqual([
      "oidc--gone",
      "settings.sign_in_methods.policy.auto_launch_unavailable",
    ]);
  });

  it("can not be changed again while a change is saved", async () => {
    let answer = (_policy: AuthPolicy) => {};
    mocks.updateAuthPolicy.mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    const wrapper = await mountCard();

    await chooseLaunch(wrapper, "oidc--one");
    expect(launchSelect(wrapper).props("disabled")).toBe(true);

    answer(authPolicy({ auto_launch_provider_id: "oidc--one" }));
    await flushPromises();
    expect(launchSelect(wrapper).props("disabled")).toBe(false);
  });

  it("copies the address that always shows the login page", async () => {
    const wrapper = await mountCard();
    const address = `${window.location.origin}${window.location.pathname}?local=1`;

    expect(wrapper.get(LOGIN_PAGE).text()).toBe(address);
    await wrapper
      .get('[data-testid="sign-in-policy-copy-login-page"]')
      .trigger("click");
    await flushPromises();

    expect(mocks.copyToClipboard).toHaveBeenCalledWith(address);
    expect(mocks.toast.success).toHaveBeenCalledWith(
      "settings.server_url.copied",
    );
  });

  it("shows the server's own address when Home Assistant shows the app", async () => {
    window.history.replaceState({}, "", "/api/hassio_ingress/token/");
    mocks.serverInfo.value = {
      homeassistant_addon: true,
      internal_url: SERVER_ADDRESS,
    };

    const wrapper = await mountCard();

    expect(wrapper.get(LOGIN_PAGE).text()).toBe(`${SERVER_ADDRESS}/?local=1`);
  });

  it("shows the remote app with this server filled in over Remote Access", async () => {
    mocks.currentRemoteId.value = REMOTE_ID;

    const wrapper = await mountCard();

    expect(wrapper.get(LOGIN_PAGE).text()).toBe(
      `https://app.music-assistant.io/?remote_id=${REMOTE_ID}&local=1`,
    );
  });
});

describe("while the policy loads", () => {
  const PLACEHOLDER = '[data-slot="skeleton"]';

  beforeEach(() => {
    mocks.getAuthPolicy.mockReturnValue(new Promise(() => {}));
  });

  it("keeps room for the card on a server with a sign-in provider", async () => {
    mocks.providers = { "oidc--one": { type: ProviderType.AUTH } };

    const wrapper = await mountCard();

    expect(wrapper.find(PLACEHOLDER).exists()).toBe(true);
  });

  it("keeps no room on a server without one, where no card will come", async () => {
    mocks.providers = { "spotify--one": { type: ProviderType.MUSIC } };

    const wrapper = await mountCard();

    expect(wrapper.find(PLACEHOLDER).exists()).toBe(false);
  });
});

describe("who can see and change the policy", () => {
  it("is read-only without the scope to manage users", async () => {
    mocks.hasScope.mockImplementation((scope) => scope !== Scope.USERS_MANAGE);

    const wrapper = await mountCard();

    expect(launchSelect(wrapper).props("disabled")).toBe(true);
  });

  it("is not shown to someone who may not read the policy", async () => {
    mocks.getAuthPolicy.mockRejectedValue(
      new ApiCommandError(
        "Not allowed",
        INSUFFICIENT_PERMISSIONS_ERROR_CODE,
        "Not allowed",
      ),
    );

    const wrapper = await mountCard();

    expect(wrapper.find(CARD).exists()).toBe(false);
    expect(mocks.getAuthPolicy).toHaveBeenCalledWith({
      suppressGlobalError: true,
    });
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  it("tells when the policy could not be loaded", async () => {
    mocks.getAuthPolicy.mockRejectedValue(new Error("Connection lost"));

    const wrapper = await mountCard();

    expect(wrapper.find(CARD).exists()).toBe(false);
    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "settings.settings_load_failed",
    );
  });
});

describe("a change on the server", () => {
  const signalChange = async () => {
    const [event, callback] = mocks.subscribe.mock.calls[0];
    expect(event).toBe(EventType.AUTH_SIGNIN_METHODS_UPDATED);
    callback();
    await flushPromises();
  };

  it("reloads the policy and the methods", async () => {
    serverHas(withoutLinkedAdmin, []);
    const wrapper = await mountCard();
    expect(wrapper.find(CARD).exists()).toBe(false);

    serverHas({ auto_launch_provider_id: "oidc--one" });
    await signalChange();

    expect(launchSelect(wrapper).props("modelValue")).toBe("oidc--one");
  });

  it("shows that the chosen method is no longer available", async () => {
    serverHas({ auto_launch_provider_id: "oidc--one" });
    const wrapper = await mountCard();
    expect(wrapper.get(LAUNCH_LABEL).text()).toBe("Example ID");

    serverHas({ auto_launch_provider_id: "oidc--one" }, []);
    await signalChange();

    expect(wrapper.get(LAUNCH_LABEL).text()).toBe(
      "settings.sign_in_methods.policy.auto_launch_unavailable",
    );
  });

  it("is no longer listened for once the card is gone", async () => {
    const wrapper = await mountCard();

    wrapper.unmount();

    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  });
});
