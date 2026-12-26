import CreateUserDialog from "@/components/users/CreateUserDialog.vue";
import { ApiCommandError } from "@/plugins/api";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "vue-sonner";
import {
  exampleId,
  familyId,
  homeAssistantMethod,
  passwordMethod,
} from "../../fixtures/sign_in_methods";

const { apiMock, storeMock } = vi.hoisted(() => ({
  apiMock: {
    players: {},
    createUser: vi.fn(),
    getAuthProviders: vi.fn(),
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

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api: apiMock,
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
  useI18n: () => ({
    t: (key: string, named?: { methods?: string }) =>
      named?.methods ? `${key} ${named.methods}` : key,
  }),
}));

const passthrough = { template: "<div><slot /></div>" };

function mountDialog(): VueWrapper {
  return mount(CreateUserDialog, {
    props: { modelValue: true },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        Dialog: passthrough,
        DialogContent: passthrough,
        DialogFooter: passthrough,
        DialogHeader: passthrough,
        DialogTitle: passthrough,
        Button: passthrough,
        MultiSelect: true,
        // the options only render in an open menu, which the test DOM can't open
        SelectContent: passthrough,
        SelectItem: {
          props: ["value"],
          template: '<div :data-value="value"><slot /></div>',
        },
      },
    },
  });
}

/** The roles on offer. */
const offeredRoles = (wrapper: VueWrapper) =>
  wrapper
    .findAll("[data-value]")
    .map((option) => option.attributes("data-value"));

async function mountWithIdentityProvider(): Promise<VueWrapper> {
  apiMock.getAuthProviders.mockResolvedValue([passwordMethod, exampleId]);
  const wrapper = mountDialog();
  await flushPromises();
  return wrapper;
}

async function submit(wrapper: VueWrapper): Promise<void> {
  await wrapper.get("form").trigger("submit");
  await flushPromises();
}

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.createUser.mockResolvedValue({});
  apiMock.getAuthProviders.mockResolvedValue([passwordMethod]);
});

describe("CreateUserDialog", () => {
  it("offers the roles the server lists, a custom one by its name", async () => {
    const wrapper = mountDialog();
    await flushPromises();

    const options = wrapper
      .findAll("[data-value]")
      .map((option) => [option.attributes("data-value"), option.text()]);
    expect(options).toContainEqual(["household_member", "Household member"]);
    // the service role is for integrations, so a new user isn't offered it
    expect(options.map(([value]) => value)).toEqual([
      "admin",
      "user",
      "guest",
      "household_member",
    ]);
  });

  it("asks for the role above the fold, right after the name fields", () => {
    const wrapper = mountDialog();

    const labels = wrapper
      .findAll('[data-slot="field-label"]')
      .map((label) => label.text());
    expect(labels.slice(0, 3)).toEqual([
      "auth.username",
      "auth.display_name",
      "auth.role",
    ]);
  });

  it("creates a user with a password and an optional email address", async () => {
    const wrapper = mountDialog();
    await wrapper.get('input[name="username"]').setValue("person");
    await wrapper.get('input[name="email"]').setValue("person@example.com");
    await wrapper.get('input[name="password"]').setValue("password123");
    await wrapper.get('input[name="confirmPassword"]').setValue("password123");
    await submit(wrapper);

    expect(apiMock.createUser).toHaveBeenCalledExactlyOnceWith(
      "person",
      "password123",
      "user",
      undefined,
      "person@example.com",
      undefined,
      { suppressGlobalError: true },
    );
  });

  it("asks for a password of at least 8 characters", async () => {
    const wrapper = await mountWithIdentityProvider();
    await wrapper.get('input[name="username"]').setValue("person");
    await wrapper.get('input[name="password"]').setValue("short");
    await wrapper.get('input[name="confirmPassword"]').setValue("short");
    await submit(wrapper);

    expect(wrapper.text()).toContain("auth.password_min_length");
    expect(apiMock.createUser).not.toHaveBeenCalled();
  });
});

describe("CreateUserDialog sign-in choice", () => {
  it("is not there without an identity provider", async () => {
    apiMock.getAuthProviders.mockResolvedValue([
      passwordMethod,
      homeAssistantMethod,
    ]);
    const wrapper = mountDialog();
    await flushPromises();

    expect(wrapper.text()).not.toContain("auth.sign_in_with");
    expect(wrapper.findAll('input[type="password"]')).toHaveLength(2);
  });

  it("starts with a password when there is an identity provider", async () => {
    const wrapper = await mountWithIdentityProvider();

    expect(wrapper.text()).toContain("auth.sign_in_with");
    expect(wrapper.findAll('input[type="password"]')).toHaveLength(2);
  });

  it("creates a user without a password", async () => {
    const wrapper = await mountWithIdentityProvider();
    await wrapper.get('input[name="username"]').setValue("person");
    // filled in before the other choice was made, and no longer asked for
    await wrapper.get('input[name="password"]').setValue("short");
    await wrapper.get("#signInWith-method").trigger("click");
    await wrapper.get('input[name="email"]').setValue("person@example.com");

    expect(wrapper.find('input[type="password"]').exists()).toBe(false);
    await submit(wrapper);

    expect(apiMock.createUser).toHaveBeenCalledExactlyOnceWith(
      "person",
      undefined,
      "user",
      undefined,
      "person@example.com",
      undefined,
      { suppressGlobalError: true },
    );
  });

  it("requires the email address of a user without a password", async () => {
    const wrapper = await mountWithIdentityProvider();
    await wrapper.get('input[name="username"]').setValue("person");
    await wrapper.get("#signInWith-method").trigger("click");
    await submit(wrapper);

    expect(wrapper.text()).toContain("auth.field_required");
    expect(apiMock.createUser).not.toHaveBeenCalled();
  });

  it("no longer asks for the email address after a switch back to a password", async () => {
    const wrapper = await mountWithIdentityProvider();
    await wrapper.get('input[name="username"]').setValue("person");
    await wrapper.get("#signInWith-method").trigger("click");
    await submit(wrapper);
    await wrapper.get("#signInWith-password").trigger("click");
    await wrapper.get('input[name="password"]').setValue("password123");
    await wrapper.get('input[name="confirmPassword"]').setValue("password123");
    await submit(wrapper);

    expect(wrapper.text()).not.toContain("auth.field_required");
    expect(apiMock.createUser).toHaveBeenCalledExactlyOnceWith(
      "person",
      "password123",
      "user",
      undefined,
      undefined,
      undefined,
      { suppressGlobalError: true },
    );
  });

  it("names what the user signs in with", async () => {
    apiMock.getAuthProviders.mockResolvedValue([
      passwordMethod,
      homeAssistantMethod,
      exampleId,
      familyId,
    ]);
    const wrapper = mountDialog();
    await flushPromises();
    await wrapper.get("#signInWith-method").trigger("click");

    expect(wrapper.text()).toContain(
      "auth.sign_in_with_method_hint Example ID or Family ID",
    );
  });

  it("leaves out the roles that need a password", async () => {
    const wrapper = await mountWithIdentityProvider();
    await wrapper.get("#signInWith-method").trigger("click");

    expect(offeredRoles(wrapper)).toEqual(["user", "household_member"]);

    await wrapper.get("#signInWith-password").trigger("click");

    expect(offeredRoles(wrapper)).toContain("admin");
  });

  it("falls back to the user role when the chosen one needs a password", async () => {
    const wrapper = await mountWithIdentityProvider();
    wrapper
      .getComponent({ name: "Select" })
      .vm.$emit("update:modelValue", "admin");
    await wrapper.get('input[name="username"]').setValue("person");
    await wrapper.get("#signInWith-method").trigger("click");
    await wrapper.get('input[name="email"]').setValue("person@example.com");
    await submit(wrapper);

    expect(apiMock.createUser.mock.calls[0][2]).toBe("user");
  });

  it("shows why the server refused the user", async () => {
    apiMock.createUser.mockRejectedValue(
      new ApiCommandError("Refused", 3, "This email address is in use."),
    );
    const wrapper = await mountWithIdentityProvider();
    await wrapper.get('input[name="username"]').setValue("person");
    await wrapper.get("#signInWith-method").trigger("click");
    await wrapper.get('input[name="email"]').setValue("person@example.com");
    await submit(wrapper);

    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "This email address is in use.",
    );
  });
});
