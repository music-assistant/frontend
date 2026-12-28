import RcComputerCapture from "@/components/room-correction/RcComputerCapture.vue";
import type { AudioInput } from "@/plugins/companion";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

const MIC: AudioInput = {
  id: "mic-1",
  name: "USB microphone",
  channels: 1,
  isDefault: true,
};

describe("RcComputerCapture", () => {
  it("picks a microphone plugged in after the list was empty", async () => {
    const wrapper = mount(RcComputerCapture, {
      props: { inputs: [], starting: false },
      global: { plugins: [i18n] },
    });

    await wrapper.setProps({ inputs: [MIC] });
    const use = wrapper
      .findAll("button")
      .find((button) => button.text() === "Use this microphone")!;
    await use.trigger("click");

    expect(wrapper.emitted("start")).toEqual([["mic-1", 0]]);
  });
});
