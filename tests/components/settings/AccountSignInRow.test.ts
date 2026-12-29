import { ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
import {
  type AuthPolicy,
  EventType,
  Scope,
  type SignInMethod,
} from "@/plugins/api/interfaces";
import SignInMethodsSettings from "@/views/settings/SignInMethodsSettings.vue";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authPolicy, withoutLinkedAdmin } from "../../fixtures/auth_policy";
import { signInMethod } from "../../fixtures/sign_in_methods";

const mocks = vi.hoisted(() => ({
  getAuthPolicy: vi.fn<MusicAssistantApi["getAuthPolicy"]>(),
  getPasskeyAddresses: vi.fn<MusicAssistantApi["getPasskeyAddresses"]>(),
  getSignInOptions: vi.fn<MusicAssistantApi["getSignInOptions"]>(),
  hasScope: vi.fn<(scope: Scope) => boolean>(),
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
    providers: {},
    serverInfo: { value: undefined },
    subscribe: mocks.subscribe,
    updateAuthPolicy: mocks.updateAuthPolicy,
  },
}));
vi.mock("@/plugins/remote/connection-manager", () => ({
  remoteConnectionManager: { currentRemoteId: { value: null } },
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: mocks.hasScope },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({ toast: mocks.toast }));

const INVALID_DATA_ERROR_CODE = 3;
const INSUFFICIENT_PERMISSIONS_ERROR_CODE = 22;
const REFUSAL = "Link a sign-in to an administrator account first.";

const ROW = '[data-testid="account-sign-in"]';
const PLACEHOLDER = '[data-slot="skeleton"]';
const PASSKEYS = '[data-testid="account-passkeys"]';
const NOT_SET_UP = '[data-testid="passkeys-not-set-up"]';
const PASSWORD_SWITCH = '[data-testid="sign-in-policy-password-switch"]';
const LINK_ADMIN_HINT = '[data-testid="sign-in-policy-link-admin-first"]';
const NOT_IN_FORCE = '[data-testid="sign-in-policy-not-in-force"]';
const CONFIRM = '[data-testid="sign-in-policy-confirm-turn-off"]';
const CANCEL = '[data-testid="cancel"]';
const REMOTE_APP = "https://app.music-assistant.io";

const slotStub = { template: "<div><slot /></div>" };
// of the card about the login page
const SelectStub = {
  name: "Select",
  props: ["modelValue", "disabled"],
  emits: ["update:modelValue"],
  template: "<div />",
};

enableAutoUnmount(afterEach);

async function mountRow() {
  const wrapper = mount(SignInMethodsSettings, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        // the list of the providers, which has tests of its own
        ProviderListSettings: {
          template: '<div><slot /><slot name="leading" /></div>',
        },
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
        SelectTrigger: true,
        SelectContent: true,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountRow>>;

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

const passwordSwitch = (wrapper: Wrapper) => wrapper.get(PASSWORD_SWITCH);
const isOn = (wrapper: Wrapper) =>
  passwordSwitch(wrapper).attributes("data-state") === "checked";
const isDisabled = (wrapper: Wrapper) =>
  passwordSwitch(wrapper).attributes("disabled") !== undefined;
const addresses = (wrapper: Wrapper) =>
  wrapper
    .findAll('[data-testid="passkey-address"]')
    .map((address) => address.text());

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
  mocks.getPasskeyAddresses.mockResolvedValue([]);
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
});

describe("signing in with a password", () => {
  it("is on by default", async () => {
    serverHas(withoutLinkedAdmin, []);

    const wrapper = await mountRow();

    expect(wrapper.find(ROW).exists()).toBe(true);
    expect(isOn(wrapper)).toBe(true);
    expect(wrapper.find(NOT_IN_FORCE).exists()).toBe(false);
  });

  it("can not be turned off before an administrator linked a sign-in", async () => {
    serverHas(withoutLinkedAdmin);

    const wrapper = await mountRow();

    expect(isDisabled(wrapper)).toBe(true);
    expect(wrapper.get(`${LINK_ADMIN_HINT} a`).attributes("data-route")).toBe(
      "profilesecurity",
    );
  });

  it("is turned off once that is confirmed", async () => {
    const wrapper = await mountRow();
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
    const wrapper = await mountRow();

    await passwordSwitch(wrapper).trigger("click");
    await wrapper.get(CANCEL).trigger("click");
    await flushPromises();

    expect(wrapper.find(CONFIRM).exists()).toBe(false);
    expect(mocks.updateAuthPolicy).not.toHaveBeenCalled();
    expect(isOn(wrapper)).toBe(true);
  });

  it("is turned on without a question", async () => {
    serverHas({ password_login_enabled: false });
    const wrapper = await mountRow();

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
    const wrapper = await mountRow();

    await turnOff(wrapper);

    expect(isDisabled(wrapper)).toBe(true);
    expect(wrapper.find('[role="status"]').exists()).toBe(true);

    answer(authPolicy({ password_login_enabled: false }));
    await flushPromises();

    expect(isDisabled(wrapper)).toBe(false);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });

  it("goes back to what the server has when the change is refused", async () => {
    const wrapper = await mountRow();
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
    const wrapper = await mountRow();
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

    const wrapper = await mountRow();

    expect(wrapper.find(NOT_IN_FORCE).exists()).toBe(true);
    expect(wrapper.find(LINK_ADMIN_HINT).exists()).toBe(false);
    expect(isOn(wrapper)).toBe(false);
    expect(isDisabled(wrapper)).toBe(false);
  });

  it("gives no warning while it is off and in force", async () => {
    serverHas({ password_login_enabled: false });

    const wrapper = await mountRow();

    expect(wrapper.find(NOT_IN_FORCE).exists()).toBe(false);
  });
});

describe("the method the login page opens by itself", () => {
  it("stays as it was last chosen", async () => {
    const wrapper = await mountRow();
    wrapper
      .findComponent(SelectStub)
      .vm.$emit("update:modelValue", "oidc--one");
    await flushPromises();

    await turnOff(wrapper);

    expect(mocks.updateAuthPolicy).toHaveBeenLastCalledWith(false, "oidc--one");
  });

  it("stays when it is not loaded", async () => {
    serverHas(
      { password_login_enabled: false, auto_launch_provider_id: "oidc--gone" },
      [],
    );
    const wrapper = await mountRow();

    await passwordSwitch(wrapper).trigger("click");
    await flushPromises();

    expect(mocks.updateAuthPolicy).toHaveBeenCalledExactlyOnceWith(
      true,
      "oidc--gone",
    );
  });
});

describe("who can see and change it", () => {
  it("is read-only without the scope to manage users", async () => {
    mocks.hasScope.mockImplementation((scope) => scope !== Scope.USERS_MANAGE);

    const wrapper = await mountRow();

    expect(isDisabled(wrapper)).toBe(true);
  });

  it("shows the account without the switch to someone who may not read the policy", async () => {
    mocks.getAuthPolicy.mockRejectedValue(
      new ApiCommandError(
        "Not allowed",
        INSUFFICIENT_PERMISSIONS_ERROR_CODE,
        "Not allowed",
      ),
    );
    mocks.getPasskeyAddresses.mockResolvedValue([REMOTE_APP]);

    const wrapper = await mountRow();

    expect(wrapper.get(ROW).text()).toContain(
      "settings.sign_in_methods.account.title",
    );
    expect(wrapper.find(PASSWORD_SWITCH).exists()).toBe(false);
    expect(addresses(wrapper)).toEqual([REMOTE_APP]);
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });
});

describe("while it loads", () => {
  it("keeps room for its fields, which come in together", async () => {
    let answer!: (addresses: string[]) => void;
    mocks.getPasskeyAddresses.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    // the policy is there, the passkey addresses are not
    const wrapper = await mountRow();

    expect(wrapper.get(ROW).find(PLACEHOLDER).exists()).toBe(true);
    expect(wrapper.find(PASSWORD_SWITCH).exists()).toBe(false);

    answer([REMOTE_APP]);
    await flushPromises();

    expect(wrapper.get(ROW).find(PLACEHOLDER).exists()).toBe(false);
    expect(wrapper.find(PASSWORD_SWITCH).exists()).toBe(true);
    expect(addresses(wrapper)).toEqual([REMOTE_APP]);
  });

  it("keeps that room while only the policy is missing", async () => {
    mocks.getAuthPolicy.mockReturnValue(new Promise(() => {}));
    mocks.getPasskeyAddresses.mockResolvedValue([REMOTE_APP]);

    const wrapper = await mountRow();

    expect(wrapper.get(ROW).find(PLACEHOLDER).exists()).toBe(true);
    expect(wrapper.find(PASSKEYS).exists()).toBe(false);
  });
});

describe("where passkeys work", () => {
  it("shows the addresses as the server gives them", async () => {
    const own = "https://music.example.com:8443";
    mocks.getPasskeyAddresses.mockResolvedValue([own, REMOTE_APP]);

    const wrapper = await mountRow();

    expect(addresses(wrapper)).toEqual([own, REMOTE_APP]);
    expect(wrapper.find(NOT_SET_UP).exists()).toBe(false);
  });

  it("leads to what has to be set up while they work nowhere", async () => {
    const wrapper = await mountRow();

    expect(addresses(wrapper)).toEqual([]);
    expect(
      wrapper
        .get(NOT_SET_UP)
        .findAll("a")
        .map((link) => link.attributes("data-route")),
    ).toEqual(["remoteaccesssettings", "networksettings"]);
  });

  it("says nothing about passkeys when the addresses could not be loaded", async () => {
    mocks.getPasskeyAddresses.mockRejectedValue(new Error("Connection lost"));

    const wrapper = await mountRow();

    expect(wrapper.find(PASSKEYS).exists()).toBe(false);
    expect(wrapper.find(PASSWORD_SWITCH).exists()).toBe(true);
    // the api reports it
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });
});

describe("a change on the server", () => {
  const signalChange = async () => {
    const [event, callback] = mocks.subscribe.mock.calls[0];
    expect(event).toBe(EventType.AUTH_SIGNIN_METHODS_UPDATED);
    callback();
    await flushPromises();
  };

  it("shows whether the password can be turned off now", async () => {
    serverHas(withoutLinkedAdmin);
    const wrapper = await mountRow();
    expect(isDisabled(wrapper)).toBe(true);

    serverHas({});
    await signalChange();

    expect(isDisabled(wrapper)).toBe(false);
  });

  it("is not undone by an older answer that arrives later", async () => {
    let answerFirst = (_policy: AuthPolicy) => {};
    mocks.getAuthPolicy.mockReturnValueOnce(
      new Promise((resolve) => (answerFirst = resolve)),
    );
    const wrapper = await mountRow();

    serverHas({ password_login_enabled: false });
    await signalChange();
    answerFirst(authPolicy());
    await flushPromises();

    expect(isOn(wrapper)).toBe(false);
  });
});
