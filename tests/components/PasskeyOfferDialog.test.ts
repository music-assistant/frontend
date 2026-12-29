import PasskeyOfferDialog from "@/components/PasskeyOfferDialog.vue";
import { usePasskeyOffer } from "@/composables/usePasskeyOffer";
import { isPasskeyOfferDeclined } from "@/helpers/passkey_offer";
import { isPasskeyUseRemembered } from "@/helpers/passkey_use";
import { registerPasskey } from "@/helpers/passkeys";
import type { PasskeyInfo } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import {
  DOMWrapper,
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "vue-sonner";

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api: { serverInfo: { value: { server_id: "server-a" } } },
}));
vi.mock("@/plugins/api/helpers", () => ({
  getDeviceName: () => "Web (Chrome on Mac)",
}));
vi.mock("@/plugins/store", () => ({
  store: { currentUser: { user_id: "user-1" }, dialogActive: false },
}));
vi.mock("@/helpers/passkeys", () => ({ registerPasskey: vi.fn() }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

enableAutoUnmount(afterEach);

describe("PasskeyOfferDialog", () => {
  const { open } = usePasskeyOffer();
  const page = new DOMWrapper(document.body);
  const isDeclined = () => isPasskeyOfferDeclined("server-a", "user-1");
  let wrapper: VueWrapper;

  async function click(selector: string) {
    await page.get(selector).trigger("click");
    await flushPromises();
  }

  beforeEach(async () => {
    vi.resetAllMocks();
    localStorage.clear();
    store.dialogActive = false;
    wrapper = mount(PasskeyOfferDialog, {
      attachTo: document.body,
      global: { mocks: { $t: (key: string) => key } },
    });
    open.value = true;
    await flushPromises();
  });

  it("adds a passkey named after the device and confirms it", async () => {
    let openAtPrompt: boolean | undefined;
    vi.mocked(registerPasskey).mockImplementation(async () => {
      openAtPrompt = open.value;
      return {} as PasskeyInfo;
    });

    await click('[data-testid="accept-passkey-offer"]');

    expect(registerPasskey).toHaveBeenCalledExactlyOnceWith(
      "Web (Chrome on Mac)",
    );
    expect(openAtPrompt).toBe(false);
    expect(toast.success).toHaveBeenCalledExactlyOnceWith(
      "auth.passkeys.added",
    );
    expect(isDeclined()).toBe(false);
  });

  it("remembers that this browser has a passkey for the server once one is added", async () => {
    vi.mocked(registerPasskey).mockResolvedValueOnce(null);
    await click('[data-testid="accept-passkey-offer"]');
    expect(isPasskeyUseRemembered("server-a")).toBe(false);

    vi.mocked(registerPasskey).mockResolvedValueOnce({} as PasskeyInfo);
    open.value = true;
    await flushPromises();
    await click('[data-testid="accept-passkey-offer"]');
    expect(isPasskeyUseRemembered("server-a")).toBe(true);
  });

  it("closes without a word, and not for good, when the user closes the browser's prompt", async () => {
    vi.mocked(registerPasskey).mockResolvedValue(null);

    await click('[data-testid="accept-passkey-offer"]');

    expect(open.value).toBe(false);
    expect(isDeclined()).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("tells why no passkey was added", async () => {
    vi.mocked(registerPasskey).mockRejectedValue(
      new DOMException("Jargon", "InvalidStateError"),
    );

    await click('[data-testid="accept-passkey-offer"]');

    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "auth.passkeys.already_added",
    );
  });

  it.each([
    ["Not now", '[data-testid="decline-passkey-offer"]'],
    ["the close button", '[data-slot="dialog-close"]'],
  ])("is turned down for good with %s", async (_what, selector) => {
    await click(selector);

    expect(open.value).toBe(false);
    expect(isDeclined()).toBe(true);
    expect(registerPasskey).not.toHaveBeenCalled();
  });

  it("keeps the shortcuts of the page away while it is open", async () => {
    expect(store.dialogActive).toBe(true);

    await click('[data-testid="decline-passkey-offer"]');

    expect(store.dialogActive).toBe(false);
  });

  it("closes, and not for good, when it is removed while open", () => {
    wrapper.unmount();

    expect(open.value).toBe(false);
    expect(store.dialogActive).toBe(false);
    expect(isDeclined()).toBe(false);
  });
});
