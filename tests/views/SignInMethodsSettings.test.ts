import ProviderList from "@/components/settings/providers/ProviderList.vue";
import SignInPolicyCard from "@/components/settings/sign-in/SignInPolicyCard.vue";
import { ProviderType } from "@/plugins/api/interfaces";
import ProviderListSettings from "@/views/settings/ProviderListSettings.vue";
import SignInMethodsSettings from "@/views/settings/SignInMethodsSettings.vue";
import { shallowMount } from "@vue/test-utils";
import { expect, it } from "vitest";

it("shows the sign-in policy above the providers of the sign-in methods", () => {
  const wrapper = shallowMount(SignInMethodsSettings, {
    global: { stubs: { ProviderListSettings: false } },
  });

  expect(wrapper.getComponent(ProviderListSettings).props("type")).toBe(
    ProviderType.AUTH,
  );
  const card = wrapper.getComponent(SignInPolicyCard).element;
  const list = wrapper.getComponent(ProviderList).element;
  expect(
    card.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
