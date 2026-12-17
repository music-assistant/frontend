import WebPlayerPrompt from "@/components/WebPlayerPrompt.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/store", () => ({ store: { deviceType: "phone" } }));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

function mountPrompt(enabling = false) {
  return mount(WebPlayerPrompt, {
    props: { enabling },
    global: { mocks: { $t: (key: string) => key } },
  });
}

describe("WebPlayerPrompt", () => {
  it("offers to play on this device, with a way to accept and to decline", () => {
    const wrapper = mountPrompt();

    expect(wrapper.attributes("aria-label")).toBe("play_on_this_device");
    expect(wrapper.text()).toContain("play_on_this_device");
    expect(wrapper.text()).toContain("player_select.web_player_prompt");
    expect(wrapper.findAll("button").map((button) => button.text())).toEqual([
      "player_select.web_player_decline",
      "settings.enable",
    ]);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });

  it("shows the icon of the kind of device it runs on", () => {
    expect(mountPrompt().find("svg.lucide-smartphone").exists()).toBe(true);
  });

  it("emits the answer", async () => {
    const wrapper = mountPrompt();
    const [decline, enable] = wrapper.findAll("button");

    await enable.trigger("click");
    expect(wrapper.emitted("enable")).toHaveLength(1);

    await decline.trigger("click");
    expect(wrapper.emitted("decline")).toHaveLength(1);
  });

  it("is busy and takes no further answer while the web player starts", () => {
    const wrapper = mountPrompt(true);

    expect(wrapper.find('[role="status"]').exists()).toBe(true);
    for (const button of wrapper.findAll("button")) {
      expect(button.attributes("disabled")).toBeDefined();
    }
  });
});
