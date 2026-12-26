import LinkedSignIns from "@/components/profile/LinkedSignIns.vue";
import { ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
import {
  type AuthProvider,
  AuthProviderType,
  type User,
  type UserIdentity,
} from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { user } from "../fixtures/user";

const mocks = vi.hoisted(() => ({
  getUserIdentities: vi.fn<MusicAssistantApi["getUserIdentities"]>(),
  startLink: vi.fn(),
  store: { currentUser: undefined as User | undefined },
  toast: { success: vi.fn(), error: vi.fn() },
  unlinkIdentity: vi.fn<MusicAssistantApi["unlinkIdentity"]>(),
  useLinkSignIn: vi.fn(),
}));

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api: {
    getUserIdentities: mocks.getUserIdentities,
    unlinkIdentity: mocks.unlinkIdentity,
  },
}));
vi.mock("@/plugins/store", () => ({ store: mocks.store }));
vi.mock("@/composables/useLinkSignIn", () => ({
  useLinkSignIn: mocks.useLinkSignIn,
}));
vi.mock("@/composables/useExternalSignIn", () => ({
  HOME_ASSISTANT_PROVIDER_ID: "homeassistant",
}));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: translate }),
}));
vi.mock("vue-sonner", () => ({ toast: mocks.toast }));

function translate(key: string, named?: { name?: string }) {
  return named?.name ? `${key} ${named.name}` : key;
}

const slotStub = { template: "<div><slot /></div>" };

const oidcAccount: UserIdentity = {
  identity_id: "identity-1",
  user_id: "user-id",
  provider_type: AuthProviderType.OIDC,
  provider_id: "oidc--1",
  provider_name: "Example ID",
  issuer: "https://id.example.com/",
  email: "person@example.com",
  email_verified: true,
  display_name: "A Person",
  created_at: "2024-01-01T00:00:00Z",
  last_login_at: "2024-03-01T00:00:00Z",
};
const homeAssistantAccount: UserIdentity = {
  ...oidcAccount,
  identity_id: "identity-2",
  provider_type: AuthProviderType.HOME_ASSISTANT,
  provider_id: "homeassistant",
  provider_name: "Home Assistant",
  email: null,
  email_verified: false,
  display_name: null,
  last_login_at: null,
};

enableAutoUnmount(afterEach);

async function mountCard({
  linkMethods = [] as AuthProvider[],
  needsOtherAddress = false,
  startedProviderId = null as string | null,
} = {}) {
  mocks.useLinkSignIn.mockReturnValue({
    linkMethods: ref(linkMethods),
    needsOtherAddress: ref(needsOtherAddress),
    startedProviderId: ref(startedProviderId),
    startLink: mocks.startLink,
  });
  const wrapper = mount(LinkedSignIns, {
    global: {
      mocks: { $t: translate },
      // the dialog opens in a portal, so plain stand-ins show it in place
      stubs: {
        AlertDialog: {
          props: ["open"],
          template: '<div v-if="open"><slot /></div>',
        },
        AlertDialogContent: slotStub,
        AlertDialogTitle: slotStub,
        AlertDialogDescription: slotStub,
        AlertDialogCancel: slotStub,
        AlertDialogAction: { template: "<button><slot /></button>" },
      },
    },
  });
  await flushPromises();
  return wrapper;
}

function rows(wrapper: Awaited<ReturnType<typeof mountCard>>) {
  return wrapper.findAll('[data-testid="linked-sign-in"]');
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.store.currentUser = user({ has_password: true });
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.getUserIdentities.mockResolvedValue([
    oidcAccount,
    homeAssistantAccount,
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the description of the card", () => {
  it("speaks of the password of a user who has one", async () => {
    const wrapper = await mountCard();

    expect(wrapper.get('[data-slot="card-description"]').text()).toBe(
      "auth.linked_sign_ins.description",
    );
  });

  it("speaks of no password to a user without one", async () => {
    mocks.store.currentUser = user({ has_password: false });

    const wrapper = await mountCard();

    expect(wrapper.get('[data-slot="card-description"]').text()).toBe(
      "auth.linked_sign_ins.description_no_password",
    );
  });
});

describe("the list of linked sign-ins", () => {
  it("shows the provider, the account and when it was last used", async () => {
    const [first] = rows(await mountCard());

    expect(first.text()).toContain("Example ID");
    expect(first.text()).toContain("person@example.com");
    expect(first.text()).toContain(
      `last_used: ${new Date(oidcAccount.last_login_at!).toLocaleString()}`,
    );
  });

  it("shows the display name of an account without an email address", async () => {
    mocks.getUserIdentities.mockResolvedValue([
      { ...oidcAccount, email: null },
    ]);

    const [first] = rows(await mountCard());

    expect(first.text()).toContain("A Person");
  });

  it("shows when an account was linked that has no last use", async () => {
    const [, second] = rows(await mountCard());

    expect(second.text()).toContain("Home Assistant");
    expect(second.text()).toContain(
      `auth.linked_sign_ins.linked_on: ${new Date(homeAssistantAccount.created_at).toLocaleString()}`,
    );
    expect(second.text()).not.toContain("last_used");
  });

  it("says so when there are none", async () => {
    mocks.getUserIdentities.mockResolvedValue([]);

    const wrapper = await mountCard();

    expect(wrapper.get('[data-testid="no-linked-sign-ins"]').text()).toBe(
      "auth.linked_sign_ins.none",
    );
  });

  it("doesn't claim there are none when they can't be loaded", async () => {
    mocks.getUserIdentities.mockRejectedValue(new Error("Connection lost"));

    const wrapper = await mountCard();

    expect(wrapper.get('[data-testid="no-linked-sign-ins"]').text()).toBe(
      "auth.linked_sign_ins.load_failed",
    );
  });
});

describe("unlinking a sign-in", () => {
  async function askToUnlink() {
    const wrapper = await mountCard();
    await wrapper.get('[data-testid="unlink-sign-in"]').trigger("click");
    return wrapper;
  }

  it("asks first, naming the account", async () => {
    const wrapper = await askToUnlink();

    expect(wrapper.text()).toContain(
      "auth.linked_sign_ins.unlink_confirm Example ID (person@example.com)",
    );
    expect(mocks.unlinkIdentity).not.toHaveBeenCalled();
  });

  it("unlinks the account and loads the list again", async () => {
    mocks.unlinkIdentity.mockResolvedValue(undefined);
    const wrapper = await askToUnlink();
    mocks.getUserIdentities.mockResolvedValue([homeAssistantAccount]);

    await wrapper
      .get('[data-testid="confirm-unlink-sign-in"]')
      .trigger("click");
    await flushPromises();

    expect(mocks.unlinkIdentity).toHaveBeenCalledExactlyOnceWith(
      "identity-1",
      undefined,
    );
    expect(mocks.toast.success).toHaveBeenCalledWith(
      "auth.linked_sign_ins.unlinked",
    );
    expect(rows(wrapper)).toHaveLength(1);
  });

  it("shows why the server refused it", async () => {
    mocks.unlinkIdentity.mockRejectedValue(
      new ApiCommandError("This is your only way to sign in.", 1),
    );
    const wrapper = await askToUnlink();

    await wrapper
      .get('[data-testid="confirm-unlink-sign-in"]')
      .trigger("click");
    await flushPromises();

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "This is your only way to sign in.",
    );
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(rows(wrapper)).toHaveLength(2);
  });
});

describe("linking another sign-in", () => {
  const method = {
    provider_id: "oidc--1",
    name: "Example ID",
  } as AuthProvider;

  it("starts a link with the method that is picked", async () => {
    const wrapper = await mountCard({ linkMethods: [method] });
    const button = wrapper.get('[data-testid="link-sign-in"]');

    await button.trigger("click");

    expect(button.text()).toBe("auth.linked_sign_ins.link Example ID");
    expect(mocks.startLink).toHaveBeenCalledExactlyOnceWith("oidc--1");
  });

  it("offers nothing else while the browser leaves for one", async () => {
    const wrapper = await mountCard({
      linkMethods: [method, { ...method, provider_id: "oidc--2" }],
      startedProviderId: "oidc--1",
    });

    expect(
      wrapper
        .findAll('[data-testid="link-sign-in"]')
        .map((button) => button.attributes("disabled")),
    ).toEqual(["", ""]);
  });

  it("tells where it works when it doesn't work here", async () => {
    const wrapper = await mountCard({ needsOtherAddress: true });

    expect(wrapper.find('[data-testid="link-sign-in"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="link-needs-other-address"]').text()).toBe(
      "auth.linked_sign_ins.link_needs_direct_address",
    );
  });

  it("loads the list again once an account is linked", async () => {
    mocks.getUserIdentities.mockResolvedValue([]);
    const wrapper = await mountCard();
    mocks.getUserIdentities.mockResolvedValue([oidcAccount]);

    const [onLinked] = mocks.useLinkSignIn.mock.calls[0];
    onLinked();
    await flushPromises();

    expect(rows(wrapper)).toHaveLength(1);
  });
});
