import SignInPolicyCard from "@/components/settings/sign-in/SignInPolicyCard.vue";
import { ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
import {
  type AuthPolicy,
  AuthProviderType,
  EventType,
  Scope,
  type ServerInfoMessage,
  type SignInMethod,
} from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { passkeyMethod, signInMethod } from "../../fixtures/sign_in_methods";

const mocks = vi.hoisted(() => ({
  copyToClipboard: vi.fn<(text: string) => Promise<boolean>>(),
  currentRemoteId: { value: null as string | null },
  getAuthPolicy: vi.fn<MusicAssistantApi["getAuthPolicy"]>(),
  getSignInOptions: vi.fn<MusicAssistantApi["getSignInOptions"]>(),
  hasScope: vi.fn<(scope: Scope) => boolean>(),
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
    getSignInOptions: mocks.getSignInOptions,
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

const INVALID_DATA_ERROR_CODE = 3;
const INSUFFICIENT_PERMISSIONS_ERROR_CODE = 22;
const REFUSAL = "Link a sign-in to an administrator account first.";
const NONE = "none";

const CARD = '[data-testid="sign-in-policy"]';
const PASSWORD_SWITCH = '[data-testid="sign-in-policy-password-switch"]';
const LINK_ADMIN_HINT = '[data-testid="sign-in-policy-link-admin-first"]';
const NOT_IN_FORCE = '[data-testid="sign-in-policy-not-in-force"]';
const CONFIRM = '[data-testid="sign-in-policy-confirm-turn-off"]';
const CANCEL = '[data-testid="cancel"]';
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

const policy = (overrides: Partial<AuthPolicy> = {}): AuthPolicy => ({
  password_login_enabled: true,
  auto_launch_provider_id: null,
  can_disable_password_login: true,
  cannot_disable_reason: null,
  ...overrides,
});
const withoutLinkedAdmin = {
  can_disable_password_login: false,
  cannot_disable_reason: "policy_no_admin_identity",
};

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
  const wrapper = mount(SignInPolicyCard, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        // the dialog opens in a portal, so plain stand-ins show it in place
        AlertDialog: {
          props: ["open"],
          emits: ["update:open"],
          provide(this: { $emit: (event: string, open: boolean) => void }) {
            return { closeDialog: () => this.$emit("update:open", false) };
          },
          template: '<div v-if="open"><slot /></div>',
        },
        AlertDialogContent: slotStub,
        AlertDialogTitle: slotStub,
        AlertDialogDescription: slotStub,
        AlertDialogCancel: {
          inject: ["closeDialog"],
          template:
            '<button data-testid="cancel" @click="closeDialog"><slot /></button>',
        },
        AlertDialogAction: {
          inject: ["closeDialog"],
          template: '<button @click="closeDialog"><slot /></button>',
        },
        RouterLink: {
          props: ["to"],
          template: '<a :data-route="to.name"><slot /></a>',
        },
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
  mocks.getAuthPolicy.mockResolvedValue(policy(overrides));
  mocks.getSignInOptions.mockResolvedValue({
    methods,
    password_enabled: true,
    auto_launch_provider_id: null,
    passkey_rp_id: null,
  });
}

const passwordSwitch = (wrapper: Wrapper) => wrapper.get(PASSWORD_SWITCH);
const isOn = (wrapper: Wrapper) =>
  passwordSwitch(wrapper).attributes("data-state") === "checked";
const isDisabled = (wrapper: Wrapper) =>
  passwordSwitch(wrapper).attributes("disabled") !== undefined;
const launchSelect = (wrapper: Wrapper) => wrapper.findComponent(SelectStub);
const launchOptions = (wrapper: Wrapper) =>
  wrapper
    .findAll(LAUNCH_OPTION)
    .map((option) => [option.attributes("data-value"), option.text()]);

async function chooseLaunch(wrapper: Wrapper, value: string) {
  launchSelect(wrapper).vm.$emit("update:modelValue", value);
  await flushPromises();
}

async function turnOff(wrapper: Wrapper) {
  await passwordSwitch(wrapper).trigger("click");
  await wrapper.get(CONFIRM).trigger("click");
  await flushPromises();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mocks.hasScope.mockReturnValue(true);
  mocks.subscribe.mockReturnValue(mocks.unsubscribe);
  mocks.copyToClipboard.mockResolvedValue(true);
  mocks.currentRemoteId.value = null;
  mocks.serverInfo.value = {
    homeassistant_addon: false,
    internal_url: SERVER_ADDRESS,
  };
  mocks.updateAuthPolicy.mockImplementation(async (enabled, providerId) =>
    policy({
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

describe("signing in with a password", () => {
  it("is on by default, with nothing to open automatically", async () => {
    serverHas(withoutLinkedAdmin, []);

    const wrapper = await mountCard();

    expect(wrapper.find(CARD).exists()).toBe(true);
    expect(isOn(wrapper)).toBe(true);
    expect(wrapper.find(NOT_IN_FORCE).exists()).toBe(false);
    expect(launchSelect(wrapper).exists()).toBe(false);
  });

  it("can not be turned off before an administrator linked a sign-in", async () => {
    serverHas(withoutLinkedAdmin);

    const wrapper = await mountCard();

    expect(isDisabled(wrapper)).toBe(true);
    expect(wrapper.get(`${LINK_ADMIN_HINT} a`).attributes("data-route")).toBe(
      "profilesecurity",
    );
  });

  it("is turned off once that is confirmed", async () => {
    const wrapper = await mountCard();
    expect(isDisabled(wrapper)).toBe(false);
    expect(wrapper.find(LINK_ADMIN_HINT).exists()).toBe(false);

    await passwordSwitch(wrapper).trigger("click");
    expect(mocks.updateAuthPolicy).not.toHaveBeenCalled();
    expect(isOn(wrapper)).toBe(true);

    await wrapper.get(CONFIRM).trigger("click");
    await flushPromises();

    expect(mocks.updateAuthPolicy).toHaveBeenCalledExactlyOnceWith(false, null);
    expect(isOn(wrapper)).toBe(false);
    expect(mocks.toast.success).toHaveBeenCalledWith("settings.settings_saved");
  });

  it("stays on when turning it off is cancelled", async () => {
    const wrapper = await mountCard();

    await passwordSwitch(wrapper).trigger("click");
    await wrapper.get(CANCEL).trigger("click");
    await flushPromises();

    expect(wrapper.find(CONFIRM).exists()).toBe(false);
    expect(mocks.updateAuthPolicy).not.toHaveBeenCalled();
    expect(isOn(wrapper)).toBe(true);
  });

  it("is turned on without a question", async () => {
    serverHas({ password_login_enabled: false });
    const wrapper = await mountCard();

    await passwordSwitch(wrapper).trigger("click");
    await flushPromises();

    expect(wrapper.find(CONFIRM).exists()).toBe(false);
    expect(mocks.updateAuthPolicy).toHaveBeenCalledExactlyOnceWith(true, null);
    expect(isOn(wrapper)).toBe(true);
  });

  it("can not be changed again while a change is saved", async () => {
    let answer = (_policy: AuthPolicy) => {};
    mocks.updateAuthPolicy.mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    const wrapper = await mountCard();

    await turnOff(wrapper);

    expect(isDisabled(wrapper)).toBe(true);
    expect(launchSelect(wrapper).props("disabled")).toBe(true);
    expect(wrapper.find('[role="status"]').exists()).toBe(true);

    answer(policy({ password_login_enabled: false }));
    await flushPromises();

    expect(isDisabled(wrapper)).toBe(false);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });

  it("goes back to what the server has when the change is refused", async () => {
    const wrapper = await mountCard();
    serverHas(withoutLinkedAdmin);
    mocks.updateAuthPolicy.mockRejectedValue(
      new ApiCommandError(REFUSAL, INVALID_DATA_ERROR_CODE, REFUSAL),
    );

    await turnOff(wrapper);

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(REFUSAL);
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(isOn(wrapper)).toBe(true);
    // the refusal tells that the administrator is no longer linked
    expect(isDisabled(wrapper)).toBe(true);
    expect(wrapper.find(LINK_ADMIN_HINT).exists()).toBe(true);
  });

  it("stays as it was when the server can not be reached", async () => {
    const wrapper = await mountCard();
    mocks.updateAuthPolicy.mockRejectedValue(new Error("Connection lost"));
    mocks.getAuthPolicy.mockRejectedValue(new Error("Connection lost"));

    await turnOff(wrapper);

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "settings.save_failed",
    );
    expect(isOn(wrapper)).toBe(true);
  });

  it("warns when it is off but not in force", async () => {
    serverHas({ ...withoutLinkedAdmin, password_login_enabled: false });

    const wrapper = await mountCard();

    expect(wrapper.find(NOT_IN_FORCE).exists()).toBe(true);
    expect(wrapper.find(LINK_ADMIN_HINT).exists()).toBe(false);
    expect(isOn(wrapper)).toBe(false);
    expect(isDisabled(wrapper)).toBe(false);
  });

  it("gives no warning while it is off and in force", async () => {
    serverHas({ password_login_enabled: false });

    const wrapper = await mountCard();

    expect(wrapper.find(NOT_IN_FORCE).exists()).toBe(false);
  });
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

    expect(launchSelect(wrapper).exists()).toBe(false);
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

    await passwordSwitch(wrapper).trigger("click");
    await flushPromises();

    expect(mocks.updateAuthPolicy).toHaveBeenCalledExactlyOnceWith(
      true,
      "oidc--gone",
    );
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

describe("who can see and change the policy", () => {
  it("is read-only without the scope to manage users", async () => {
    mocks.hasScope.mockImplementation((scope) => scope !== Scope.USERS_MANAGE);

    const wrapper = await mountCard();

    expect(isDisabled(wrapper)).toBe(true);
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
    expect(isDisabled(wrapper)).toBe(true);

    serverHas({ auto_launch_provider_id: "oidc--one" });
    await signalChange();

    expect(isDisabled(wrapper)).toBe(false);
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

  it("is not undone by an older answer that arrives later", async () => {
    let answerFirst = (_policy: AuthPolicy) => {};
    mocks.getAuthPolicy.mockReturnValueOnce(
      new Promise((resolve) => (answerFirst = resolve)),
    );
    const wrapper = await mountCard();

    serverHas({ password_login_enabled: false });
    await signalChange();
    answerFirst(policy());
    await flushPromises();

    expect(isOn(wrapper)).toBe(false);
  });

  it("is no longer listened for once the card is gone", async () => {
    const wrapper = await mountCard();

    wrapper.unmount();

    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
  });
});
