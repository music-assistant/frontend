import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { HOMEASSISTANT_SYSTEM_USER } from "@/helpers/users";
import {
  ConfigEntryType,
  Scope,
  UserRole,
  type ConfigEntry,
  type CoreConfig,
  type User,
} from "@/plugins/api/interfaces";
import UserManagement from "@/views/settings/UserManagement.vue";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";
import {
  exampleId,
  homeAssistantMethod,
  passwordMethod,
} from "../fixtures/sign_in_methods";
import { user } from "../fixtures/user";

const { apiMock, hasScopeMock, routeMock, routerMock, storeMock } = vi.hoisted(
  () => ({
    apiMock: {
      getAllUsers: vi.fn(),
      getAuthProviders: vi.fn(),
      getCoreConfig: vi.fn(),
    },
    hasScopeMock: vi.fn<(scope: Scope) => boolean>(),
    routeMock: { query: {} as Record<string, string> },
    routerMock: { push: vi.fn(), replace: vi.fn() },
    storeMock: { currentUser: { user_id: "admin-1" } },
  }),
);

vi.mock("@/plugins/api", () => ({ api: apiMock }));

vi.mock("@/plugins/store", () => ({ store: storeMock }));

vi.mock("@/plugins/auth", () => ({ authManager: { hasScope: hasScopeMock } }));

vi.mock("@/composables/roles", () => ({
  loadRoles: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("vue-sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRoute: () => routeMock,
  useRouter: () => routerMock,
}));

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

const passthrough = { template: "<div><slot /></div>" };

// the form is covered where it lives
const editConfigStub = {
  name: "EditConfig",
  props: { configEntries: Array, disabled: Boolean, inlineSave: Boolean },
  template: "<div data-testid='edit-config' />",
};

const accounts = () => [
  user({
    user_id: "ha",
    username: HOMEASSISTANT_SYSTEM_USER,
    role: UserRole.SERVICE,
    display_name: "Home Assistant Integration",
  }),
  user({ user_id: "marcel", username: "marcel", display_name: "Marcel" }),
];

async function mountView(users: User[] = accounts()) {
  apiMock.getAllUsers.mockResolvedValue(users);
  apiMock.getAuthProviders.mockResolvedValue([
    passwordMethod,
    homeAssistantMethod,
    exampleId,
  ]);
  const wrapper = mount(UserManagement, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        // covered by their own tests; here they only add noise if mounted for real
        CreateUserDialog: true,
        RoleManagement: true,
        EditUserDialog: true,
        DisableUserDialog: true,
        DeleteUserDialog: true,
        ManageTokensDialog: true,
        RevokeTokenDialog: true,
        // the test DOM can't open the menu with a pointer, so its content
        // renders inline and the offered actions can be read from each card
        DropdownMenu: passthrough,
        DropdownMenuContent: passthrough,
        DropdownMenuItem: passthrough,
        DropdownMenuSeparator: true,
        DropdownMenuTrigger: passthrough,
        EditConfig: editConfigStub,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

describe("UserManagement", () => {
  it("heads the page with the header of the users", async () => {
    const wrapper = await mountView();

    expect(wrapper.getComponent(SettingsPageHeader).props("page")).toBe(
      "users",
    );
  });

  beforeEach(() => {
    hasScopeMock.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    apiMock.getCoreConfig.mockResolvedValue(webserverConfig());
  });

  it("shows the System badge only on the Home Assistant account's card", async () => {
    const wrapper = await mountView();

    const cards = wrapper.findAll('[data-slot="card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0].text()).toContain("auth.system_user");
    expect(cards[1].text()).not.toContain("auth.system_user");
  });

  it("offers no disable or delete action for the Home Assistant account", async () => {
    const wrapper = await mountView();

    const [systemCard, memberCard] = wrapper.findAll('[data-slot="card"]');
    expect(systemCard.text()).toContain("auth.edit_user");
    expect(systemCard.text()).toContain("auth.manage_tokens");
    expect(systemCard.text()).not.toContain("auth.disable_user");
    expect(systemCard.text()).not.toContain("auth.delete_user");
    expect(memberCard.text()).toContain("auth.disable_user");
    expect(memberCard.text()).toContain("auth.delete_user");
  });

  it("lists the users without a way to change them to a role that only reads them", async () => {
    hasScopeMock.mockImplementation(
      scopeChecker([...BUILTIN_ROLE_SCOPES.guest, Scope.USERS_READ]),
    );

    const wrapper = await mountView();

    expect(wrapper.findAll('[data-slot="card"]')).toHaveLength(2);
    expect(wrapper.text()).not.toContain("auth.create_user");
    expect(wrapper.text()).not.toContain("auth.edit_user");
    expect(wrapper.text()).not.toContain("auth.manage_tokens");
  });

  it("puts the roles in a tab next to the users", async () => {
    const wrapper = await mountView();

    expect(wrapper.findAll('[role="tab"]').map((tab) => tab.text())).toEqual([
      "auth.users",
      "auth.roles",
    ]);
    // the pill tabs the rest of the app uses, not the underlined list
    expect(
      wrapper.get('[data-slot="tabs-list"]').attributes("data-variant"),
    ).toBe("default");
  });
});

describe("UserManagement sign-ins", () => {
  const email = "person@example.com";

  beforeEach(() => {
    hasScopeMock.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    apiMock.getCoreConfig.mockResolvedValue(webserverConfig());
  });

  async function badgesOf(overrides: Partial<User>) {
    const wrapper = await mountView([user(overrides)]);
    return wrapper
      .get('[data-slot="card"]')
      .findAll('[data-slot="badge"]')
      .map((badge) => badge.text());
  }

  it("shows the email address of a user and finds the user by it", async () => {
    const wrapper = await mountView([
      user({ user_id: "1", username: "one", email }),
      user({ user_id: "2", username: "two" }),
    ]);
    expect(wrapper.findAll('[data-slot="card"]')[0].text()).toContain(email);

    await wrapper.get("input").setValue("person@");

    expect(wrapper.findAll('[data-slot="card"]')).toHaveLength(1);
  });

  it("shows a badge for each way a user signs in, a method by its name", async () => {
    expect(
      await badgesOf({
        email,
        login_methods: ["password", "homeassistant", "oidc--one"],
      }),
    ).toEqual(["auth.password", "Home Assistant", "Example ID"]);
  });

  it("shows a badge for a passkey", async () => {
    expect(await badgesOf({ email, login_methods: ["passkey"] })).toEqual([
      "Passkey",
    ]);
  });

  it("shows no badge for a method the server no longer lists", async () => {
    expect(await badgesOf({ email, login_methods: ["oidc--gone"] })).toEqual(
      [],
    );
  });

  it("says that a user with only an email address has no active sign-in", async () => {
    expect(await badgesOf({ email, login_methods: [] })).toEqual([
      "auth.no_active_sign_in",
    ]);
    expect(await badgesOf({ email: null, login_methods: [] })).toEqual([]);
  });

  it("shows no badges when the server sends no login methods", async () => {
    expect(await badgesOf({ email })).toEqual([]);
  });
});

describe("UserManagement account access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasScopeMock.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
  });

  it("lets who may change the server settings choose whether people register themselves", async () => {
    apiMock.getCoreConfig.mockResolvedValue(
      webserverConfig({ selfRegistration: true }),
    );

    const wrapper = await mountView();

    expect(apiMock.getCoreConfig).toHaveBeenCalledWith("webserver");
    const entries = wrapper
      .getComponent(editConfigStub)
      .props("configEntries") as ConfigEntry[];
    expect(entries.map((entry) => entry.key)).toEqual([
      "auth_allow_self_registration",
    ]);
  });

  it("shows nothing when the server has no account access settings", async () => {
    apiMock.getCoreConfig.mockResolvedValue(webserverConfig());

    const wrapper = await mountView();

    expect(wrapper.find('[data-testid="edit-config"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="settings-page-form"]').exists()).toBe(
      false,
    );
  });

  it("shows nothing to a role that may not change the server settings", async () => {
    hasScopeMock.mockImplementation(
      scopeChecker([...BUILTIN_ROLE_SCOPES.guest, Scope.USERS_READ]),
    );

    const wrapper = await mountView();

    expect(apiMock.getCoreConfig).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="edit-config"]').exists()).toBe(false);
  });
});

// the settings of the webserver; the self-registration only once the server
// puts it in a category of its own
function webserverConfig({ selfRegistration = false } = {}): CoreConfig {
  const entry = (key: string, category: string): ConfigEntry => ({
    key,
    category,
    type: ConfigEntryType.BOOLEAN,
    label: key,
    default_value: true,
    required: false,
    options: [],
    value: true,
  });
  const entries = [
    entry("server_name", "generic"),
    entry("log_level", "generic"),
    ...(selfRegistration
      ? [entry("auth_allow_self_registration", "account_access")]
      : []),
  ];
  return {
    domain: "webserver",
    last_error: null,
    values: Object.fromEntries(entries.map((e) => [e.key, e])),
  };
}
