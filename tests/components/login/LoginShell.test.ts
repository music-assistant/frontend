import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import LoginShell from "@/components/login/LoginShell.vue";

describe("LoginShell", () => {
  it("hides the page until it may show", async () => {
    const wrapper = mount(LoginShell, {
      props: { visible: false },
      global: { mocks: { $t: (_key: string, fallback: string) => fallback } },
    });
    const main = wrapper.get("main");

    expect(main.classes()).toContain("hidden");
    // an !important display utility next to it would show the page anyway
    expect(main.classes()).not.toContain("flex");

    await wrapper.setProps({ visible: true });

    expect(main.classes()).toContain("flex");
    expect(main.classes()).not.toContain("hidden");
  });
});
