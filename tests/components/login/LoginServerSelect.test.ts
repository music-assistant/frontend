import LoginServerSelect from "@/components/login/LoginServerSelect.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { buttonWithText, withFallbackTexts } from "./helpers";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

function mountSelect(
  props: Partial<InstanceType<typeof LoginServerSelect>["$props"]> = {},
) {
  return mount(LoginServerSelect, {
    props: {
      serverAddress: "",
      remoteIdParts: ["", "", "", ""],
      remoteOnly: false,
      showServerAddress: true,
      remoteIdComplete: false,
      connecting: false,
      connectionError: null,
      ...props,
    },
    global: withFallbackTexts,
  });
}

const remote = { remoteOnly: true, showServerAddress: false };

describe("LoginServerSelect", () => {
  it("connects only once there is a server address", async () => {
    const wrapper = mountSelect({ serverAddress: "  " });
    const connect = buttonWithText(wrapper, "Connect")!;
    expect(connect.attributes("disabled")).toBeDefined();

    await wrapper.setProps({ serverAddress: "http://server:8095" });
    expect(connect.attributes("disabled")).toBeUndefined();
    await connect.trigger("click");
    await wrapper.get("input").trigger("keyup.enter");

    expect(wrapper.emitted("connect")).toHaveLength(2);
  });

  it("ties the reason of a refused address to its input", () => {
    const wrapper = mountSelect({ connectionError: "No answer" });

    const input = wrapper.get("input");
    expect(input.attributes("aria-invalid")).toBe("true");
    expect(
      wrapper.get(`[id="${input.attributes("aria-describedby")}"]`).text(),
    ).toBe("No answer");
  });

  it("connects only with a complete remote ID", async () => {
    const wrapper = mountSelect(remote);
    const connect = buttonWithText(wrapper, "Connect")!;
    expect(wrapper.findAll("input")).toHaveLength(4);
    expect(connect.attributes("disabled")).toBeDefined();

    await wrapper.setProps({ remoteIdComplete: true });

    expect(connect.attributes("disabled")).toBeUndefined();
  });

  it("offers the QR scanner for a remote ID only", async () => {
    expect(buttonWithText(mountSelect(), "Scan QR")).toBeUndefined();

    const wrapper = mountSelect(remote);
    await buttonWithText(wrapper, "Scan QR")!.trigger("click");

    expect(wrapper.emitted("scanQr")).toHaveLength(1);
  });

  it("can't be changed while it connects", () => {
    const wrapper = mountSelect({ ...remote, connecting: true });

    for (const control of wrapper.findAll("input, button")) {
      expect(control.attributes("disabled")).toBeDefined();
    }
  });
});
