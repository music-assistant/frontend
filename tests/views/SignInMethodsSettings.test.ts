import AccountSignInRow from "@/components/settings/sign-in/AccountSignInRow.vue";
import ProviderList from "@/components/settings/providers/ProviderList.vue";
import SignInPolicyCard from "@/components/settings/sign-in/SignInPolicyCard.vue";
import { ProviderType } from "@/plugins/api/interfaces";
import ProviderListSettings from "@/views/settings/ProviderListSettings.vue";
import SignInMethodsSettings from "@/views/settings/SignInMethodsSettings.vue";
import { shallowMount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";

vi.mock("@/composables/settings/useSignInPolicy", () => ({
  useSignInPolicy: () => ({
    policy: null,
    loading: false,
    saving: false,
    browserMethods: [],
    savePolicy: vi.fn(),
  }),
}));
vi.mock("@/plugins/api", () => ({
  api: { getPasskeyAddresses: vi.fn().mockResolvedValue([]) },
}));

it("shows the login page card above the list, which starts with the account", () => {
  const wrapper = shallowMount(SignInMethodsSettings, {
    global: {
      stubs: {
        ProviderListSettings: false,
        ProviderList: { template: '<div><slot name="leading" /></div>' },
      },
    },
  });

  expect(wrapper.getComponent(ProviderListSettings).props("type")).toBe(
    ProviderType.AUTH,
  );
  const card = wrapper.getComponent(SignInPolicyCard).element;
  const list = wrapper.getComponent(ProviderList);
  expect(
    card.compareDocumentPosition(list.element) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(list.findComponent(AccountSignInRow).exists()).toBe(true);
});
