import PasswordSettings from "@/components/profile/PasswordSettings.vue";
import { ApiCommandError } from "@/plugins/api/errors";
import { store } from "@/plugins/store";
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { user } from "../../fixtures/user";

const { apiMock, runAfterPreferenceWritesMock, toastMock } = vi.hoisted(() => ({
  apiMock: { changePassword: vi.fn() },
  runAfterPreferenceWritesMock: vi.fn(),
  toastMock: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("@/plugins/api", async () => ({
  api: apiMock,
  default: apiMock,
  ApiCommandError: (
    await vi.importActual<typeof import("@/plugins/api/errors")>(
      "@/plugins/api/errors",
    )
  ).ApiCommandError,
}));
vi.mock("@/plugins/store", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return {
    store: reactive({ currentUser: undefined, isIngressSession: false }),
  };
});
vi.mock("@/composables/userPreferences", () => ({
  runAfterPreferenceWrites: runAfterPreferenceWritesMock,
}));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("vue-sonner", () => ({ toast: toastMock }));

enableAutoUnmount(afterEach);

const INCORRECT = "Your current password is not correct.";
const INVALID_DATA = 3;
const RATE_LIMITED = 25;

const mountCard = () =>
  mount(PasswordSettings, { global: { mocks: { $t: (key: string) => key } } });

const fieldNames = (wrapper: VueWrapper) =>
  wrapper.findAll("input").map((input) => input.attributes("name"));

const fieldValues = (wrapper: VueWrapper) =>
  wrapper.findAll("input").map((input) => input.element.value);

async function fill(wrapper: VueWrapper, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    await wrapper.get(`input[name="${name}"]`).setValue(value);
  }
}

async function submit(wrapper: VueWrapper) {
  await wrapper.get("form").trigger("submit");
  await flushPromises();
}

const change = {
  currentPassword: "old-secret",
  newPassword: "new-secret",
  confirmPassword: "new-secret",
};

describe("PasswordSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.currentUser = user({ has_password: true });
    // the real one gives whatever it is handed its turn among the preference
    // writes; here there are none to wait for
    runAfterPreferenceWritesMock.mockImplementation(
      async (task: () => Promise<unknown>) => await task(),
    );
  });

  it("sends the current password along with the new one", async () => {
    apiMock.changePassword.mockResolvedValue(user({ has_password: true }));
    const wrapper = mountCard();

    expect(fieldNames(wrapper)).toEqual([
      "currentPassword",
      "newPassword",
      "confirmPassword",
    ]);
    expect(
      wrapper.get('input[name="currentPassword"]').attributes("autocomplete"),
    ).toBe("current-password");

    await fill(wrapper, change);
    await submit(wrapper);

    expect(apiMock.changePassword).toHaveBeenCalledExactlyOnceWith(
      "new-secret",
      "old-secret",
    );
    expect(toastMock.success).toHaveBeenCalledWith("auth.password_changed");
    expect(fieldValues(wrapper)).toEqual(["", "", ""]);
  });

  it("can not be saved without the current password", async () => {
    const wrapper = mountCard();
    const button = wrapper.get('button[type="submit"]');

    await fill(wrapper, { ...change, currentPassword: "" });
    expect(button.attributes("disabled")).toBeDefined();

    await fill(wrapper, { currentPassword: "old-secret" });
    expect(button.attributes("disabled")).toBeUndefined();
  });

  it("shows a wrong current password at its field and keeps the input", async () => {
    apiMock.changePassword.mockRejectedValue(
      new ApiCommandError(INCORRECT, INVALID_DATA, INCORRECT),
    );
    const wrapper = mountCard();
    await fill(wrapper, change);
    await submit(wrapper);

    const errors = wrapper.findAll('[data-slot="field-error"]');
    expect(errors.map((error) => error.text())).toEqual([INCORRECT]);
    const current = wrapper.get('input[name="currentPassword"]');
    expect(current.attributes("aria-invalid")).toBe("true");
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(fieldValues(wrapper)).toEqual(Object.values(change));

    // the next attempt starts without the error and goes through
    apiMock.changePassword.mockResolvedValue(user());
    await current.setValue("right-secret");
    expect(wrapper.find('[data-slot="field-error"]').exists()).toBe(false);
    await submit(wrapper);
    expect(apiMock.changePassword).toHaveBeenLastCalledWith(
      "new-secret",
      "right-secret",
    );
    expect(toastMock.success).toHaveBeenCalledOnce();
  });

  it("tells about a new password that is too short before asking the server", async () => {
    const wrapper = mountCard();
    await fill(wrapper, {
      ...change,
      newPassword: "short",
      confirmPassword: "short",
    });
    await submit(wrapper);

    expect(wrapper.get('[data-slot="field-error"]').text()).toBe(
      "auth.password_min_length",
    );
    expect(apiMock.changePassword).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the server's text for too many attempts",
      new ApiCommandError("Try later", RATE_LIMITED, "Try later"),
      "Try later",
    ],
    [
      "a general text when the server gives no reason",
      new Error("Connection lost"),
      "auth.password_change_failed",
    ],
  ])("shows %s", async (_name, error, text) => {
    apiMock.changePassword.mockRejectedValue(error);
    const wrapper = mountCard();
    await fill(wrapper, change);
    await submit(wrapper);

    expect(toastMock.error).toHaveBeenCalledExactlyOnceWith(text);
    expect(wrapper.find('[data-slot="field-error"]').exists()).toBe(false);
    expect(fieldValues(wrapper)).toEqual(Object.values(change));
  });

  it("lets a user without a password set one, and then change it", async () => {
    store.currentUser = user({ has_password: false });
    apiMock.changePassword.mockResolvedValue(user({ has_password: true }));
    const wrapper = mountCard();

    expect(wrapper.text()).toContain("auth.set_password_description");
    expect(wrapper.get('button[type="submit"]').text()).toBe(
      "auth.set_password",
    );
    expect(fieldNames(wrapper)).toEqual(["newPassword", "confirmPassword"]);

    await fill(wrapper, {
      newPassword: "new-secret",
      confirmPassword: "new-secret",
    });
    await submit(wrapper);

    expect(apiMock.changePassword).toHaveBeenCalledExactlyOnceWith(
      "new-secret",
      undefined,
    );
    expect(toastMock.success).toHaveBeenCalledWith("auth.password_set");
    expect(store.currentUser?.has_password).toBe(true);
    expect(wrapper.text()).toContain("auth.change_password");
    expect(fieldNames(wrapper)).toEqual([
      "currentPassword",
      "newPassword",
      "confirmPassword",
    ]);
    expect(fieldValues(wrapper)).toEqual(["", "", ""]);
  });

  it("asks the current password when the server does not say whether there is one", () => {
    store.currentUser = user();

    expect(fieldNames(mountCard())).toContain("currentPassword");
  });

  it("leaves an account that was signed in since the save alone", async () => {
    let landSave: () => void = () => {};
    apiMock.changePassword.mockImplementation(
      () =>
        new Promise((resolve) => {
          landSave = () => resolve(user());
        }),
    );
    const wrapper = mountCard();
    await fill(wrapper, change);
    await submit(wrapper);

    store.currentUser = user({ user_id: "alex-1", username: "alex" });
    landSave();
    await flushPromises();

    expect(store.currentUser.user_id).toBe("alex-1");
  });
});
