import DeviceSignInDialog from "@/components/DeviceSignInDialog.vue";
import {
  openDeviceSignIn,
  useDeviceSignIn,
} from "@/composables/useDeviceSignIn";
import { ApiCommandError, type MusicAssistantApi } from "@/plugins/api";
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
import { user } from "../fixtures/user";

const { api } = vi.hoisted(() => ({
  api: {
    getDeviceSignIn: vi.fn<MusicAssistantApi["getDeviceSignIn"]>(),
    approveDeviceSignIn: vi.fn<MusicAssistantApi["approveDeviceSignIn"]>(),
    denyDeviceSignIn: vi.fn<MusicAssistantApi["denyDeviceSignIn"]>(),
  },
}));

const translate = vi.hoisted(
  () => (key: string, args?: object) =>
    args ? `${key} ${JSON.stringify(args)}` : key,
);

vi.mock("@/plugins/api", async () => ({
  ...(await vi.importActual<object>("@/plugins/api/errors")),
  api,
}));
vi.mock("@/plugins/store", () => ({ store: { dialogActive: false } }));
vi.mock("@/plugins/i18n", () => ({ $t: translate }));
vi.mock("vue-sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

enableAutoUnmount(afterEach);

const APPLE_TV = {
  user_code: "RB4CSU66",
  device_name: "Apple TV (Living room)",
  expires_in: 596,
};
const wrongCode = () =>
  new ApiCommandError("Wrong code", 3, "This code is not correct");
// each leaves the user where they are, with its reason
const REFUSALS: [Error, string][] = [
  [
    new ApiCommandError("Not allowed", 22, "You can't do this"),
    "You can't do this",
  ],
  [
    new ApiCommandError("Wait", 25, "Try again in 30 seconds"),
    "Try again in 30 seconds",
  ],
  [new Error("Connection lost"), "auth.device_sign_in.failed"],
];

const ALLOW = '[data-testid="allow-device"]';
const DENY = '[data-testid="deny-device"]';
const CONTINUE = '[data-testid="look-up-device"]';
const CLOSE = '[data-slot="dialog-close"]';

describe("DeviceSignInDialog", () => {
  const { open } = useDeviceSignIn();
  const page = new DOMWrapper(document.body);
  let wrapper: VueWrapper | undefined;

  function mountDialog() {
    wrapper = mount(DeviceSignInDialog, {
      attachTo: document.body,
      global: { mocks: { $t: translate } },
    });
  }

  async function click(selector: string) {
    await page.get(selector).trigger("click");
    await flushPromises();
  }

  async function pressEscape() {
    await page
      .get('[data-testid="device-sign-in"]')
      .trigger("keydown", { key: "Escape" });
    await flushPromises();
  }

  async function paste(code: string) {
    await page.get("input").trigger("paste", {
      clipboardData: { getData: () => code },
    });
    await flushPromises();
  }

  async function openWith(code?: string) {
    await openDeviceSignIn(code);
    await flushPromises();
  }

  const shownCode = () =>
    page.findAll("input").map(({ element }) => element.value);
  const isAskingForCode = () => page.find(CONTINUE).exists();
  const errorText = () =>
    page.find('[data-testid="device-sign-in-error"]').exists()
      ? page.get('[data-testid="device-sign-in-error"]').text()
      : undefined;

  beforeEach(() => {
    vi.resetAllMocks();
    open.value = false;
    store.dialogActive = false;
    store.currentUser = user({ username: "person", display_name: "A Person" });
    api.getDeviceSignIn.mockResolvedValue(APPLE_TV);
    api.approveDeviceSignIn.mockResolvedValue(undefined);
    api.denyDeviceSignIn.mockResolvedValue(undefined);
    mountDialog();
  });

  describe("asking for the code", () => {
    beforeEach(() => openWith());

    it.each(["RB4CSU66", "rb4c-su66", " RB4C SU66 "])(
      "looks up a pasted code in any form (%s)",
      async (code) => {
        expect(api.getDeviceSignIn).not.toHaveBeenCalled();
        await paste(code);
        expect(shownCode()).toEqual(["RB4C", "SU66"]);

        await click(CONTINUE);

        expect(api.getDeviceSignIn).toHaveBeenCalledExactlyOnceWith("RB4CSU66");
        expect(isAskingForCode()).toBe(false);
        expect(page.find(ALLOW).exists()).toBe(true);
      },
    );

    it("goes on once the code is complete", async () => {
      expect(page.get(CONTINUE).attributes("disabled")).toBeDefined();

      await paste("RB4CSU6");
      expect(page.get(CONTINUE).attributes("disabled")).toBeDefined();
      await page.get("form").trigger("submit");
      await flushPromises();
      expect(api.getDeviceSignIn).not.toHaveBeenCalled();

      await paste("RB4CSU66");
      expect(page.get(CONTINUE).attributes("disabled")).toBeUndefined();
    });

    it.each([[wrongCode(), "This code is not correct"], ...REFUSALS])(
      "shows why a code is refused and keeps it (%s)",
      async (error, text) => {
        api.getDeviceSignIn.mockRejectedValueOnce(error);
        await paste("RB4CSU66");

        await page.get("form").trigger("submit");
        await flushPromises();

        expect(errorText()).toBe(text);
        expect(isAskingForCode()).toBe(true);
        expect(shownCode()).toEqual(["RB4C", "SU66"]);

        await page.get("form").trigger("submit");
        await flushPromises();
        expect(errorText()).toBeUndefined();
        expect(page.find(ALLOW).exists()).toBe(true);
      },
    );

    it("stays open and looks up once until the server answers", async () => {
      const answer = Promise.withResolvers<typeof APPLE_TV>();
      api.getDeviceSignIn.mockReturnValue(answer.promise);
      await paste("RB4CSU66");

      await click(CONTINUE);
      await click(CONTINUE);
      await click(CLOSE);
      await pressEscape();

      expect(api.getDeviceSignIn).toHaveBeenCalledOnce();
      expect(open.value).toBe(true);
      expect(isAskingForCode()).toBe(true);

      answer.resolve(APPLE_TV);
      await flushPromises();
      expect(page.find(ALLOW).exists()).toBe(true);
    });
  });

  describe("asking for the decision", () => {
    beforeEach(() => openWith("rb4csu66"));

    it("shows the device, its code and who it is signed in as", () => {
      const text = page.get('[data-testid="device-sign-in"]').text();

      expect(api.getDeviceSignIn).toHaveBeenCalledExactlyOnceWith("RB4CSU66");
      expect(text).toContain('{"device":"Apple TV (Living room)"}');
      expect(text).toContain('{"user":"A Person"}');
      expect(text).toContain("auth.device_sign_in.confirm_code");
      expect(page.get('[data-testid="device-code"]').text()).toBe("RB4C-SU66");
      expect(api.approveDeviceSignIn).not.toHaveBeenCalled();
    });

    it("signs the device in with Allow and confirms it", async () => {
      await click(ALLOW);

      expect(api.approveDeviceSignIn).toHaveBeenCalledExactlyOnceWith(
        "RB4CSU66",
      );
      expect(api.denyDeviceSignIn).not.toHaveBeenCalled();
      expect(open.value).toBe(false);
      expect(toast.success).toHaveBeenCalledExactlyOnceWith(
        'auth.device_sign_in.allowed {"device":"Apple TV (Living room)"}',
      );
    });

    it("refuses the device with Deny and confirms it", async () => {
      await click(DENY);

      expect(api.denyDeviceSignIn).toHaveBeenCalledExactlyOnceWith("RB4CSU66");
      expect(api.approveDeviceSignIn).not.toHaveBeenCalled();
      expect(open.value).toBe(false);
      expect(toast.success).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining("auth.device_sign_in.denied"),
      );
    });

    it.each([
      ["its button", () => click(CLOSE)],
      ["Escape", pressEscape],
    ])("decides nothing when it is closed with %s", async (_, close) => {
      await close();

      expect(open.value).toBe(false);
      expect(api.approveDeviceSignIn).not.toHaveBeenCalled();
      expect(api.denyDeviceSignIn).not.toHaveBeenCalled();
    });

    it.each([ALLOW, DENY])(
      "asks for a new code when this one has expired meanwhile (%s)",
      async (button) => {
        api.approveDeviceSignIn.mockRejectedValue(wrongCode());
        api.denyDeviceSignIn.mockRejectedValue(wrongCode());

        await click(button);

        expect(open.value).toBe(true);
        expect(isAskingForCode()).toBe(true);
        expect(errorText()).toBe("This code is not correct");
        expect(shownCode()).toEqual(["", ""]);
        expect(toast.success).not.toHaveBeenCalled();
      },
    );

    describe.each([ALLOW, DENY])("with %s", (button) => {
      it.each(REFUSALS)("stays when it fails (%s)", async (error, text) => {
        api.approveDeviceSignIn.mockRejectedValue(error);
        api.denyDeviceSignIn.mockRejectedValue(error);

        await click(button);

        expect(errorText()).toBe(text);
        expect(page.find(ALLOW).exists()).toBe(true);
        expect(page.get(ALLOW).attributes("disabled")).toBeUndefined();
        expect(toast.success).not.toHaveBeenCalled();
      });

      it("stays open and decides once until the server answers", async () => {
        const answer = Promise.withResolvers<void>();
        api.approveDeviceSignIn.mockReturnValue(answer.promise);
        api.denyDeviceSignIn.mockReturnValue(answer.promise);

        await click(button);
        await click(ALLOW);
        await click(DENY);
        await click(CLOSE);
        await pressEscape();

        expect([
          ...api.approveDeviceSignIn.mock.calls,
          ...api.denyDeviceSignIn.mock.calls,
        ]).toEqual([["RB4CSU66"]]);
        expect(open.value).toBe(true);
        expect(toast.success).not.toHaveBeenCalled();

        answer.resolve();
        await flushPromises();
        expect(open.value).toBe(false);
        expect(toast.success).toHaveBeenCalledOnce();
      });
    });
  });

  it("opens on the code with the reason when a linked code is refused", async () => {
    api.getDeviceSignIn.mockRejectedValue(wrongCode());

    await openWith("RB4CSU66");

    expect(isAskingForCode()).toBe(true);
    expect(errorText()).toBe("This code is not correct");
  });

  it("starts over each time it opens", async () => {
    await openWith("RB4CSU66");
    await click(CLOSE);

    await openWith();

    expect(isAskingForCode()).toBe(true);
    expect(shownCode()).toEqual(["", ""]);
  });

  it("keeps the shortcuts of the page away while it is open", async () => {
    await openWith("RB4CSU66");
    expect(store.dialogActive).toBe(true);

    await click(ALLOW);

    expect(store.dialogActive).toBe(false);
  });

  it("keeps the shortcuts away when it was opened before the layout is there", async () => {
    wrapper!.unmount();
    await openWith("RB4CSU66");
    expect(store.dialogActive).toBe(false);

    mountDialog();
    await flushPromises();

    expect(page.find(ALLOW).exists()).toBe(true);
    expect(store.dialogActive).toBe(true);
  });

  it("closes when it is removed while open", async () => {
    await openWith("RB4CSU66");

    wrapper!.unmount();

    expect(open.value).toBe(false);
    expect(store.dialogActive).toBe(false);
  });
});
