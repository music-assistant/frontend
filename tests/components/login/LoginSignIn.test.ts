import LoginSignIn from "@/components/login/LoginSignIn.vue";
import SignInMethodButton from "@/components/login/SignInMethodButton.vue";
import { store } from "@/plugins/store";
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signInMethod } from "../../fixtures/sign_in_methods";
import { buttonWithText, withFallbackTexts } from "./helpers";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

let comeIntoView: () => void;

class IntersectionObserverMock {
  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    comeIntoView = () => callback([{ isIntersecting: true }]);
  }
  observe() {}
  disconnect() {}
}

function mountSignIn(
  props: Partial<InstanceType<typeof LoginSignIn>["$props"]> = {},
) {
  return mount(LoginSignIn, {
    props: {
      username: "",
      password: "",
      serverName: null,
      canGoBack: false,
      authenticating: false,
      startedProviderId: null,
      openInBrowser: false,
      passwordError: null,
      loginError: null,
      signInMethods: [],
      showPasswordForm: true,
      ...props,
    },
    global: withFallbackTexts,
    attachTo: document.body,
  });
}

const filled = { username: "person", password: "secret" };

describe("LoginSignIn", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    store.isTouchscreen = false;
    document.body.innerHTML = "";
  });

  it("takes a sign-in once both fields are filled in", async () => {
    const wrapper = mountSignIn({ username: "person", password: " " });
    const signIn = buttonWithText(wrapper, "Sign In")!;
    expect(signIn.attributes("disabled")).toBeDefined();

    await wrapper.setProps(filled);
    await signIn.trigger("click");

    expect(wrapper.emitted("login")).toHaveLength(1);
  });

  it("signs in with Enter in the password field only", async () => {
    const wrapper = mountSignIn(filled);

    await wrapper.get('input[autocomplete~="username"]').trigger("keyup.enter");
    expect(wrapper.emitted("login")).toBeUndefined();

    await wrapper
      .get('input[autocomplete="current-password"]')
      .trigger("keyup.enter");
    expect(wrapper.emitted("login")).toHaveLength(1);

    await wrapper
      .get('button[aria-label="Show password"]')
      .trigger("keyup.enter");
    expect(wrapper.emitted("login")).toHaveLength(1);
  });

  it("shows and hides the password", async () => {
    const wrapper = mountSignIn(filled);
    const password = wrapper.get('input[autocomplete="current-password"]');
    expect(password.attributes("type")).toBe("password");

    await wrapper.get('button[aria-label="Show password"]').trigger("click");
    expect(password.attributes("type")).toBe("text");

    await wrapper.get('button[aria-label="Hide password"]').trigger("click");
    expect(password.attributes("type")).toBe("password");
  });

  it("keeps the focus in the password field when its toggle is pressed", () => {
    const wrapper = mountSignIn(filled);
    const press = new MouseEvent("mousedown", { cancelable: true });

    wrapper
      .get('button[aria-label="Show password"]')
      .element.dispatchEvent(press);

    expect(press.defaultPrevented).toBe(true);
  });

  it("focuses the username once, when the form comes into view", async () => {
    const wrapper = mountSignIn();
    const username = wrapper.get('input[autocomplete~="username"]').element;
    expect(document.activeElement).not.toBe(username);
    await wrapper.vm.$nextTick();

    comeIntoView();

    expect(document.activeElement).toBe(username);
  });

  it("leaves the focus to the user on a touch screen", async () => {
    store.isTouchscreen = true;
    const wrapper = mountSignIn();
    const username = wrapper.get('input[autocomplete~="username"]');
    await wrapper.vm.$nextTick();

    comeIntoView();

    expect(username.attributes("autofocus")).toBeUndefined();
    expect(document.activeElement).not.toBe(username.element);
  });

  it("leaves out the password form and keeps the reason and the methods", () => {
    const wrapper = mountSignIn({
      showPasswordForm: false,
      loginError: "Not allowed",
      signInMethods: [signInMethod()],
    });

    expect(wrapper.find("input").exists()).toBe(false);
    expect(buttonWithText(wrapper, "Sign In")).toBeUndefined();
    expect(wrapper.get('[data-testid="sign-in-error"]').text()).toBe(
      "Not allowed",
    );
    expect(wrapper.findAllComponents(SignInMethodButton)).toHaveLength(1);
  });

  it("goes back only where another server is on offer", async () => {
    const wrapper = mountSignIn();
    expect(buttonWithText(wrapper, "Use different server")).toBeUndefined();

    await wrapper.setProps({ canGoBack: true });
    await buttonWithText(wrapper, "Use different server")!.trigger("click");

    expect(wrapper.emitted("back")).toHaveLength(1);
  });
});
