import DeviceSignIn from "@/components/profile/DeviceSignIn.vue";
import { openDeviceSignIn } from "@/composables/useDeviceSignIn";
import { mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";

vi.mock("@/composables/useDeviceSignIn", () => ({ openDeviceSignIn: vi.fn() }));

it("opens the dialog where it asks for the code", async () => {
  const wrapper = mount(DeviceSignIn, {
    global: { mocks: { $t: (key: string) => key } },
  });
  expect(openDeviceSignIn).not.toHaveBeenCalled();

  await wrapper.get('[data-testid="open-device-sign-in"]').trigger("click");

  expect(openDeviceSignIn).toHaveBeenCalledExactlyOnceWith();
});
