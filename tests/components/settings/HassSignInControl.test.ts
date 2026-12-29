import HassSignInControl from "@/components/settings/home-assistant/HassSignInControl.vue";
import type { MusicAssistantApi } from "@/plugins/api";
import {
  type ConfigEntry,
  ConfigEntryType,
  type ProviderConfig,
  ProviderType,
} from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reactive } from "vue";
import { providerConfig } from "../../fixtures/providerConfig";
import { providerInstance } from "../../fixtures/providerInstance";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getProviderConfig: vi.fn<MusicAssistantApi["getProviderConfig"]>(),
    providers: {} as Record<string, unknown>,
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.providers = reactive({});
});

describe("HassSignInControl", () => {
  it.each([
    [true, "checked"],
    [false, "unchecked"],
  ])("shows whether users are created: %s", async (createUsers, state) => {
    apiMock.providers.hass_auth = signInMethod();
    apiMock.getProviderConfig.mockResolvedValue(signInConfig(createUsers));

    const wrapper = await mountControl();

    expect(apiMock.getProviderConfig).toHaveBeenCalledExactlyOnceWith(
      "hass_auth",
    );
    expect(wrapper.attributes("data-state")).toBe(state);
    expect(wrapper.attributes("disabled")).toBeUndefined();
  });

  it("offers the switch once the sign-in method has loaded", async () => {
    // a sign-in method that is not loaded has no options yet
    apiMock.getProviderConfig.mockResolvedValue(signInConfig());
    const wrapper = await mountControl();
    expect(wrapper.attributes("disabled")).toBeDefined();

    apiMock.getProviderConfig.mockResolvedValue(signInConfig(true));
    apiMock.providers.hass_auth = signInMethod();
    await flushPromises();

    expect(wrapper.attributes("data-state")).toBe("checked");
    expect(wrapper.attributes("disabled")).toBeUndefined();
  });
});

async function mountControl() {
  const wrapper = mount(HassSignInControl, { props: { label: "Sign in" } });
  await flushPromises();
  return wrapper.get('[data-testid="home-assistant-sign-in-switch"]');
}

function signInMethod() {
  return providerInstance({ type: ProviderType.AUTH, domain: "hass_auth" });
}

function signInConfig(createUsers?: boolean): ProviderConfig {
  const entry: ConfigEntry = {
    key: "create_users",
    category: "generic",
    type: ConfigEntryType.BOOLEAN,
    label: "Create users",
    default_value: true,
    required: false,
    options: [],
    value: createUsers,
  };
  return providerConfig({
    domain: "hass_auth",
    instance_id: "hass_auth",
    type: ProviderType.AUTH,
    values: createUsers === undefined ? {} : { create_users: entry },
  });
}
