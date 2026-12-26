import EditUserDialog from "@/components/users/EditUserDialog.vue";
import { HOMEASSISTANT_SYSTEM_USER } from "@/helpers/users";
import { type User, UserRole } from "@/plugins/api/interfaces";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { user } from "../../fixtures/user";

const { apiMock, storeMock } = vi.hoisted(() => ({
  apiMock: {
    players: {},
    updateUser: vi.fn(),
    getUserIdentities: vi.fn(),
    unlinkIdentity: vi.fn(),
  },
  storeMock: {
    currentUser: { user_id: "admin-1" },
    // the roles as the server lists them: the builtin ones and a custom one
    roles: [
      ...["admin", "user", "guest", "service"].map((role_id) => ({
        role_id,
        name: role_id,
        scopes: [],
        builtin: true,
      })),
      {
        role_id: "household_member",
        name: "Household member",
        scopes: [],
        builtin: false,
      },
    ],
  },
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  ApiCommandError: class extends Error {},
}));

vi.mock("@/plugins/store", () => ({ store: storeMock }));

// role names come translated through the app's i18n, keep them as their keys
vi.mock("@/plugins/i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/plugins/i18n")>()),
  $t: (key: string) => key,
}));

vi.mock("vue-sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

const passthrough = { template: "<div><slot /></div>" };

const systemAccount = user({
  user_id: "ha",
  username: HOMEASSISTANT_SYSTEM_USER,
  role: UserRole.SERVICE,
  display_name: "Home Assistant Integration",
});

function mountDialog(editedUser: User): VueWrapper {
  return mount(EditUserDialog, {
    props: {
      modelValue: true,
      user: editedUser,
    },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        Dialog: passthrough,
        DialogContent: passthrough,
        DialogFooter: passthrough,
        DialogHeader: passthrough,
        DialogTitle: passthrough,
        Button: { template: '<button type="button"><slot /></button>' },
        MultiSelect: true,
        // opens in a portal, so plain stand-ins show it in place
        AlertDialog: {
          props: ["open"],
          template: '<div v-if="open"><slot /></div>',
        },
        AlertDialogContent: passthrough,
        AlertDialogHeader: passthrough,
        AlertDialogFooter: passthrough,
        AlertDialogTitle: passthrough,
        AlertDialogDescription: passthrough,
        AlertDialogCancel: passthrough,
        AlertDialogAction: { template: "<button><slot /></button>" },
      },
    },
  });
}

async function submit(wrapper: VueWrapper): Promise<void> {
  await wrapper.get("form").trigger("submit");
  await flushPromises();
}

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.getUserIdentities.mockResolvedValue([]);
});

describe("EditUserDialog", () => {
  it("locks the system account's username and role, and hides its password fields", async () => {
    const wrapper = mountDialog(systemAccount);
    // the select shows the chosen option's label once its items are registered
    await flushPromises();

    expect(
      wrapper.get('input[name="username"]').attributes("disabled"),
    ).toBeDefined();
    expect(wrapper.text()).toContain("auth.system_user_hint");
    expect(wrapper.find('input[type="password"]').exists()).toBe(false);
    const roleTrigger = wrapper.get("#role");
    expect(roleTrigger.attributes("disabled")).toBeDefined();
    expect(roleTrigger.text()).toContain("auth.service_role");
  });

  it("leaves a regular user's username, role and password editable", () => {
    const wrapper = mountDialog(user({ username: "marcel" }));

    expect(
      wrapper.get('input[name="username"]').attributes("disabled"),
    ).toBeUndefined();
    expect(wrapper.text()).not.toContain("auth.system_user_hint");
    expect(wrapper.find('input[type="password"]').exists()).toBe(true);
    expect(wrapper.get("#role").attributes("disabled")).toBeUndefined();
  });

  it("sends the signed-in user to the profile for the own password", async () => {
    const own = mountDialog(user({ user_id: "admin-1", username: "admin" }));

    expect(own.find('input[type="password"]').exists()).toBe(false);
    expect(own.text()).toContain("auth.own_password_hint");

    const other = mountDialog(user({ username: "marcel" }));

    expect(other.find('input[type="password"]').exists()).toBe(true);
    expect(other.text()).not.toContain("auth.own_password_hint");
  });

  it("sends only the changed display name for the system account", async () => {
    const wrapper = mountDialog(systemAccount);

    await wrapper.get('input[name="displayName"]').setValue("Home Assistant");
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(apiMock.updateUser).toHaveBeenCalledWith(
      "ha",
      { displayName: "Home Assistant" },
      { suppressGlobalError: true },
    );
  });

  it("asks for the role above the fold, right after the name fields", () => {
    const wrapper = mountDialog(user({ username: "marcel" }));

    const labels = wrapper
      .findAll('[data-slot="field-label"]')
      .map((label) => label.text());
    expect(labels.slice(0, 3)).toEqual([
      "auth.username",
      "auth.display_name",
      "auth.role",
    ]);
  });

  it("shows a custom role by the name the server lists for it", async () => {
    const wrapper = mountDialog(
      user({ username: "sam", role: "household_member" }),
    );
    // the select shows the chosen option's label once its items are registered
    await flushPromises();

    expect(wrapper.get("#role").text()).toContain("Household member");
  });

  it.each([
    ["sets", null, "Person@example.com", "Person@example.com"],
    ["changes", "old@example.com", "person@example.com", "person@example.com"],
    ["clears", "person@example.com", "", ""],
  ])(
    "%s the email address",
    async (_, current: string | null, typed: string, sent: string) => {
      const wrapper = mountDialog(user({ email: current }));
      const input = wrapper.get<HTMLInputElement>('input[name="email"]');
      expect(input.element.value).toBe(current ?? "");

      await input.setValue(typed);
      await submit(wrapper);

      expect(apiMock.updateUser).toHaveBeenCalledExactlyOnceWith(
        "user-id",
        { email: sent },
        { suppressGlobalError: true },
      );
    },
  );

  it("leaves an unchanged email address out", async () => {
    const wrapper = mountDialog(user({ email: "person@example.com" }));
    await wrapper.get('input[name="displayName"]').setValue("A Person");
    await submit(wrapper);

    expect(apiMock.updateUser).toHaveBeenCalledExactlyOnceWith(
      "user-id",
      { displayName: "A Person" },
      { suppressGlobalError: true },
    );
  });

  it("speaks of no current password for a user without one", () => {
    const without = mountDialog(user({ has_password: false }));
    expect(without.text()).not.toContain("auth.password_optional_hint");

    const withOne = mountDialog(user({ has_password: true }));
    expect(withOne.text()).toContain("auth.password_optional_hint");
  });
});

describe("EditUserDialog linked sign-ins", () => {
  const identity = {
    identity_id: "identity-1",
    user_id: "user-id",
    provider_id: "oidc--one",
    provider_name: "Example ID",
    email: "person@example.com",
    created_at: "2024-01-01T00:00:00Z",
    last_login_at: null,
  };

  it("lists what the edited user signs in with, without a way to link", async () => {
    apiMock.getUserIdentities.mockResolvedValue([identity]);
    const wrapper = mountDialog(user());
    await flushPromises();

    expect(apiMock.getUserIdentities).toHaveBeenCalledExactlyOnceWith(
      "user-id",
    );
    expect(wrapper.get('[data-testid="linked-sign-in"]').text()).toContain(
      "Example ID",
    );
    expect(wrapper.find('[data-testid="link-sign-in"]').exists()).toBe(false);
  });

  it("unlinks one of the edited user, after asking", async () => {
    apiMock.getUserIdentities.mockResolvedValueOnce([identity]);
    const wrapper = mountDialog(user());
    await flushPromises();

    await wrapper.get('[data-testid="unlink-sign-in"]').trigger("click");
    expect(wrapper.text()).toContain(
      "auth.linked_sign_ins.unlink_confirm_user",
    );
    expect(apiMock.unlinkIdentity).not.toHaveBeenCalled();

    await wrapper
      .get('[data-testid="confirm-unlink-sign-in"]')
      .trigger("click");
    await flushPromises();

    expect(apiMock.unlinkIdentity).toHaveBeenCalledExactlyOnceWith(
      "identity-1",
      "user-id",
    );
    expect(wrapper.emitted("updated")).toHaveLength(1);
    expect(wrapper.find('[data-testid="linked-sign-in"]').exists()).toBe(false);
    expect(apiMock.updateUser).not.toHaveBeenCalled();
  });

  it("says so when it is the last sign-in of a user without a password", async () => {
    apiMock.getUserIdentities.mockResolvedValue([identity]);
    const wrapper = mountDialog(user({ has_password: false }));
    await flushPromises();

    await wrapper.get('[data-testid="unlink-sign-in"]').trigger("click");

    expect(wrapper.text()).toContain(
      "auth.linked_sign_ins.unlink_confirm_last_of_user",
    );
  });

  it("has neither an email address nor linked sign-ins for the system account", async () => {
    const wrapper = mountDialog(systemAccount);
    await flushPromises();

    expect(wrapper.find('input[name="email"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="user-linked-sign-ins"]').exists()).toBe(
      false,
    );
    expect(apiMock.getUserIdentities).not.toHaveBeenCalled();
  });
});
