import PasskeySettings from "@/components/profile/PasskeySettings.vue";
import { ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
import type { PasskeyInfo } from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  api: {
    deletePasskey: vi.fn<MusicAssistantApi["deletePasskey"]>(),
    finishPasskeyRegistration:
      vi.fn<MusicAssistantApi["finishPasskeyRegistration"]>(),
    getPasskeys: vi.fn<MusicAssistantApi["getPasskeys"]>(),
    getSignInOptions: vi.fn<MusicAssistantApi["getSignInOptions"]>(),
    renamePasskey: vi.fn<MusicAssistantApi["renamePasskey"]>(),
    startPasskeyRegistration:
      vi.fn<MusicAssistantApi["startPasskeyRegistration"]>(),
    serverInfo: { value: null as { external_url: string } | null },
  },
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api: mocks.api,
}));
vi.mock("@/plugins/companion", () => ({ isCompanionApp: () => false }));
vi.mock("@/plugins/api/helpers", () => ({
  getDeviceName: () => "Web (Chrome on Mac)",
}));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: translate }),
}));
vi.mock("vue-sonner", () => ({ toast: mocks.toast }));

function translate(key: string, named?: Record<string, unknown>) {
  return named ? `${key} ${Object.values(named).join(" ")}` : key;
}

const HOST = "music.example.com";

const laptop: PasskeyInfo = {
  credential_id: "credential-1",
  user_id: "user-id",
  rp_id: HOST,
  name: "Laptop",
  usable: true,
  created_at: "2024-01-01T00:00:00Z",
  last_used_at: "2024-03-01T00:00:00Z",
};
const phone: PasskeyInfo = {
  ...laptop,
  credential_id: "credential-2",
  rp_id: "old.example.com",
  name: "Phone",
  usable: false,
  last_used_at: null,
};
const createdCredential = {
  id: "AQ",
  rawId: Uint8Array.of(1).buffer,
  type: "public-key",
  response: {
    clientDataJSON: Uint8Array.of(2).buffer,
    attestationObject: Uint8Array.of(3).buffer,
  },
  getClientExtensionResults: () => ({}),
};

const createCredential = vi.fn();
const slotStub = { template: "<div><slot /></div>" };
// the dialogs open in a portal, so plain stand-ins show them in place
const dialogStub = {
  props: ["open"],
  template: '<div v-if="open"><slot /></div>',
};

enableAutoUnmount(afterEach);

async function mountCard() {
  const wrapper = mount(PasskeySettings, {
    attachTo: document.body,
    global: {
      mocks: { $t: translate },
      stubs: {
        AlertDialog: dialogStub,
        AlertDialogContent: slotStub,
        AlertDialogTitle: slotStub,
        AlertDialogDescription: slotStub,
        AlertDialogCancel: slotStub,
        AlertDialogAction: { template: "<button><slot /></button>" },
        Dialog: dialogStub,
        DialogContent: slotStub,
        DialogTitle: slotStub,
        DialogDescription: slotStub,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountCard>>;

const rows = (wrapper: Wrapper) => wrapper.findAll('[data-testid="passkey"]');

async function click(wrapper: Wrapper, testId: string) {
  await wrapper.get(`[data-testid="${testId}"]`).trigger("click");
  await flushPromises();
}

function serverWorksOn(address: string | null) {
  mocks.api.getSignInOptions.mockResolvedValue({
    methods: [],
    password_enabled: true,
    auto_launch_provider_id: null,
    passkey_rp_id: address,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("location", new URL(`https://${HOST}/`));
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("PublicKeyCredential", class {});
  Object.defineProperty(navigator, "credentials", {
    configurable: true,
    value: { create: createCredential },
  });
  createCredential.mockResolvedValue(createdCredential);
  serverWorksOn(HOST);
  mocks.api.serverInfo.value = null;
  mocks.api.getPasskeys.mockResolvedValue([laptop, phone]);
  mocks.api.startPasskeyRegistration.mockResolvedValue({
    challenge_id: "challenge-1",
    options: {
      rp: { id: HOST, name: "Music Assistant" },
      user: { id: "AQ", name: "me", displayName: "Me" },
      challenge: "AQ",
      pubKeyCredParams: [],
    },
  });
});

afterEach(() => {
  // uncovers the browser's own again
  Reflect.deleteProperty(navigator, "credentials");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the list of passkeys", () => {
  it("shows the name, the address and when it was added and last used", async () => {
    const [first] = rows(await mountCard());

    expect(first.text()).toContain("Laptop");
    expect(first.text()).toContain(`auth.passkeys.works_on ${HOST}`);
    expect(first.text()).toContain(
      `auth.passkeys.added_on: ${new Date(laptop.created_at).toLocaleString()}`,
    );
    expect(first.text()).toContain(
      `last_used: ${new Date(laptop.last_used_at!).toLocaleString()}`,
    );
  });

  it("shows no last use of a passkey that was never used", async () => {
    const [, second] = rows(await mountCard());

    expect(second.text()).not.toContain("last_used");
  });

  it("only warns at a passkey that can't be used", async () => {
    const warnings = rows(await mountCard()).map((row) =>
      row.find('[data-testid="passkey-not-usable"]').exists(),
    );

    expect(warnings).toEqual([false, true]);
  });

  it("explains what a passkey is when there are none", async () => {
    mocks.api.getPasskeys.mockResolvedValue([]);

    const empty = (await mountCard()).get('[data-testid="no-passkeys"]');

    expect(empty.text()).toContain("auth.passkeys.none");
    expect(empty.text()).toContain("auth.passkeys.none_hint");
  });

  it("doesn't claim there are none when they can't be loaded", async () => {
    mocks.api.getPasskeys.mockRejectedValue(new Error("Connection lost"));

    const wrapper = await mountCard();

    expect(wrapper.get('[data-testid="no-passkeys"]').text()).toBe(
      "auth.passkeys.load_failed",
    );
  });
});

describe("adding a passkey", () => {
  it("names it after the device and loads the list again", async () => {
    mocks.api.getPasskeys.mockResolvedValue([]);
    mocks.api.finishPasskeyRegistration.mockResolvedValue(laptop);
    const wrapper = await mountCard();
    mocks.api.getPasskeys.mockResolvedValue([laptop]);

    await click(wrapper, "add-passkey");

    expect(mocks.api.finishPasskeyRegistration).toHaveBeenCalledExactlyOnceWith(
      "challenge-1",
      expect.objectContaining({ id: "AQ", rawId: "AQ" }),
      "Web (Chrome on Mac)",
    );
    expect(mocks.toast.success).toHaveBeenCalledExactlyOnceWith(
      "auth.passkeys.added",
    );
    expect(rows(wrapper)).toHaveLength(1);
  });

  it("says nothing when the user closes the prompt", async () => {
    createCredential.mockRejectedValue(
      new DOMException("Not allowed", "NotAllowedError"),
    );
    const wrapper = await mountCard();

    await click(wrapper, "add-passkey");

    expect(createCredential).toHaveBeenCalledOnce();
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(mocks.toast.error).not.toHaveBeenCalled();
    expect(
      wrapper.get('[data-testid="add-passkey"]').attributes("disabled"),
    ).toBeUndefined();
  });

  it("can't be started twice", async () => {
    createCredential.mockReturnValue(new Promise(() => {}));
    const wrapper = await mountCard();

    await click(wrapper, "add-passkey");

    expect(
      wrapper.get('[data-testid="add-passkey"]').attributes("disabled"),
    ).toBeDefined();
  });

  it("shows why the server refused it", async () => {
    mocks.api.startPasskeyRegistration.mockRejectedValue(
      new ApiCommandError("No secure address.", 3, "No secure address."),
    );

    await click(await mountCard(), "add-passkey");

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "No secure address.",
    );
  });

  it.each([
    ["InvalidStateError", "auth.passkeys.already_added"],
    ["SecurityError", "auth.passkeys.add_failed"],
  ])("puts a %s of the browser in plain words", async (name, text) => {
    createCredential.mockRejectedValue(new DOMException("Jargon", name));

    await click(await mountCard(), "add-passkey");

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(text);
  });
});

describe("where no passkey can be added", () => {
  async function obstacle() {
    const wrapper = await mountCard();
    expect(wrapper.find('[data-testid="add-passkey"]').exists()).toBe(false);
    return wrapper.get('[data-testid="passkey-obstacle"]').text();
  }

  it("asks for a secure address when the server has none", async () => {
    serverWorksOn(null);

    expect(await obstacle()).toBe("auth.passkeys.needs_secure_address");
  });

  it("names the address to open when this is another one", async () => {
    serverWorksOn("other.example.com");

    expect(await obstacle()).toBe(
      "auth.passkeys.needs_other_address https://other.example.com",
    );
  });

  it("names the External URL of the server when that is the address", async () => {
    serverWorksOn("other.example.com");
    mocks.api.serverInfo.value = {
      external_url: "https://other.example.com:8443",
    };

    expect(await obstacle()).toBe(
      "auth.passkeys.needs_other_address https://other.example.com:8443",
    );
  });

  it("blames a browser that can't create one", async () => {
    vi.stubGlobal("PublicKeyCredential", undefined);

    expect(await obstacle()).toBe("auth.passkeys.unsupported_browser");
  });

  it("claims nothing when the server doesn't tell", async () => {
    mocks.api.getSignInOptions.mockRejectedValue(new Error("Connection lost"));

    const wrapper = await mountCard();

    expect(wrapper.find('[data-testid="add-passkey"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="passkey-obstacle"]').exists()).toBe(
      false,
    );
  });
});

describe("renaming a passkey", () => {
  async function saveName(name: string) {
    const wrapper = await mountCard();
    await click(wrapper, "rename-passkey");
    const input = wrapper.get<HTMLInputElement>("#passkey-name");
    expect(input.element.value).toBe("Laptop");
    await input.setValue(name);
    mocks.api.getPasskeys.mockResolvedValue([{ ...laptop, name: "Work" }]);
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    return wrapper;
  }

  it("saves the new name and loads the list again", async () => {
    const wrapper = await saveName(" Work ");

    expect(mocks.api.renamePasskey).toHaveBeenCalledExactlyOnceWith(
      "credential-1",
      "Work",
    );
    expect(mocks.toast.success).toHaveBeenCalledExactlyOnceWith(
      "auth.passkeys.renamed",
    );
    expect(wrapper.find("#passkey-name").exists()).toBe(false);
    expect(rows(wrapper)[0].text()).toContain("Work");
  });

  it("takes no empty name", async () => {
    const wrapper = await saveName("  ");

    expect(mocks.api.renamePasskey).not.toHaveBeenCalled();
    expect(
      wrapper.get('[data-testid="save-passkey-name"]').attributes("disabled"),
    ).toBeDefined();
  });

  it("shows why the server refused it and lets the user try again", async () => {
    mocks.api.renamePasskey.mockRejectedValue(
      new ApiCommandError("Pick another name.", 3, "Pick another name."),
    );

    const wrapper = await saveName("Work");

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "Pick another name.",
    );
    expect(wrapper.find("#passkey-name").exists()).toBe(true);
  });
});

describe("removing a passkey", () => {
  it("asks first, naming the passkey", async () => {
    const wrapper = await mountCard();

    await click(wrapper, "remove-passkey");

    expect(wrapper.text()).toContain("auth.passkeys.remove_confirm Laptop");
    expect(mocks.api.deletePasskey).not.toHaveBeenCalled();
  });

  it("removes it and loads the list again", async () => {
    const wrapper = await mountCard();
    await click(wrapper, "remove-passkey");
    mocks.api.getPasskeys.mockResolvedValue([phone]);

    await click(wrapper, "confirm-remove-passkey");

    expect(mocks.api.deletePasskey).toHaveBeenCalledExactlyOnceWith(
      "credential-1",
    );
    expect(mocks.toast.success).toHaveBeenCalledExactlyOnceWith(
      "auth.passkeys.removed",
    );
    expect(rows(wrapper)).toHaveLength(1);
  });

  it("shows why the server refused it", async () => {
    mocks.api.deletePasskey.mockRejectedValue(
      new ApiCommandError("Your only way in.", 3, "Your only way in."),
    );
    const wrapper = await mountCard();
    await click(wrapper, "remove-passkey");

    await click(wrapper, "confirm-remove-passkey");

    expect(mocks.toast.error).toHaveBeenCalledExactlyOnceWith(
      "Your only way in.",
    );
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(rows(wrapper)).toHaveLength(2);
  });
});
