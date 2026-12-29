import LoginQrScanner from "@/components/login/LoginQrScanner.vue";
import { DOMWrapper, enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withFallbackTexts } from "./helpers";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

vi.mock("vue-qrcode-reader", () => ({
  QrcodeStream: {
    name: "QrcodeStream",
    props: ["paused"],
    emits: ["detect", "error"],
    template: "<div />",
  },
}));

enableAutoUnmount(afterEach);

async function mountScanner(
  props: Partial<InstanceType<typeof LoginQrScanner>["$props"]> = {},
) {
  const wrapper = mount(LoginQrScanner, {
    props: { open: true, forGuest: false, error: null, ...props },
    global: withFallbackTexts,
    attachTo: document.body,
  });
  await wrapper.vm.$nextTick();
  return wrapper;
}

const body = () => new DOMWrapper(document.body);

describe("LoginQrScanner", () => {
  it("asks for the code of the server settings, or the host's for a guest", async () => {
    const wrapper = await mountScanner();
    expect(body().text()).toContain("server settings");

    await wrapper.setProps({ forGuest: true });

    expect(body().text()).toContain("the host is showing");
  });

  it("passes on what the camera finds and why it fails", async () => {
    const wrapper = await mountScanner();
    const stream = wrapper.getComponent({ name: "QrcodeStream" });
    const codes = [{ rawValue: "code" }];
    const failure = new Error("no camera");

    stream.vm.$emit("detect", codes);
    stream.vm.$emit("error", failure);
    await wrapper.setProps({ error: "Could not access camera" });

    expect(wrapper.emitted("detect")).toEqual([[codes]]);
    expect(wrapper.emitted("error")).toEqual([[failure]]);
    expect(body().get("[role=alert]").text()).toBe("Could not access camera");
  });

  it("closes with its button, not with Escape", async () => {
    const wrapper = await mountScanner();

    await body().get("[role=dialog]").trigger("keydown", { key: "Escape" });
    expect(wrapper.emitted("close")).toBeUndefined();

    await body().get("[data-slot=dialog-close]").trigger("click");
    expect(wrapper.emitted("close")).toHaveLength(1);
  });
});
