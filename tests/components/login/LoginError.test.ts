import LoginError from "@/components/login/LoginError.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { buttonWithText, withFallbackTexts } from "./helpers";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

function mountError(
  props: Partial<InstanceType<typeof LoginError>["$props"]> = {},
) {
  return mount(LoginError, {
    props: { title: null, message: null, detail: null, reasons: [], ...props },
    global: withFallbackTexts,
  });
}

describe("LoginError", () => {
  it("is a failed connection unless told otherwise", async () => {
    const wrapper = mountError();
    expect(wrapper.text()).toContain("Connection Failed");

    await wrapper.setProps({ title: "Couldn't join the party" });

    expect(wrapper.text()).toContain("Couldn't join the party");
    expect(wrapper.text()).not.toContain("Connection Failed");
  });

  it("lists the reasons and the detail", () => {
    const wrapper = mountError({
      message: "Try this",
      detail: "Wait 120 seconds",
      reasons: ["Direct: no answer", "Remote: not set up"],
    });

    expect(wrapper.findAll("li").map((line) => line.text())).toEqual([
      "Direct: no answer",
      "Remote: not set up",
    ]);
    expect(wrapper.text()).toContain("Wait 120 seconds");
  });

  it("can be tried again", async () => {
    const wrapper = mountError();

    await buttonWithText(wrapper, "Try Again")!.trigger("click");

    expect(wrapper.emitted("retry")).toHaveLength(1);
  });
});
