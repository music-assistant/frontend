import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

import SettingsStatusBanner from "@/components/settings/SettingsStatusBanner.vue";

enableAutoUnmount(afterEach);

describe("SettingsStatusBanner", () => {
  it("runs its action from its button", async () => {
    const wrapper = mount(SettingsStatusBanner, {
      props: { message: "Disabled", actionLabel: "Enable" },
    });

    await wrapper.get("button").trigger("click");

    expect(wrapper.get("button").text()).toBe("Enable");
    expect(wrapper.emitted("action")).toHaveLength(1);
  });

  it("has no button without an action", () => {
    const wrapper = mount(SettingsStatusBanner, {
      props: { message: "Not available" },
    });

    expect(wrapper.text()).toContain("Not available");
    expect(wrapper.find("button").exists()).toBe(false);
  });

  it("goes away when a dismissible banner is closed", async () => {
    const wrapper = mount(SettingsStatusBanner, {
      props: { message: "Disabled", dismissible: true },
    });

    await wrapper.get('button[aria-label="close"]').trigger("click");

    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it("offers both its action and closing when it is dismissible", async () => {
    const wrapper = mount(SettingsStatusBanner, {
      props: { message: "Disabled", actionLabel: "Enable", dismissible: true },
    });

    expect(wrapper.find('button[aria-label="close"]').exists()).toBe(true);
    const action = wrapper
      .findAll("button")
      .find((button) => button.text() === "Enable")!;
    await action.trigger("click");

    expect(wrapper.emitted("action")).toHaveLength(1);
  });

  it("can not be closed when it is not dismissible", () => {
    const wrapper = mount(SettingsStatusBanner, {
      props: { message: "Needs setup", actionLabel: "Start setup" },
    });

    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.find('button[aria-label="close"]').exists()).toBe(false);
  });
});
