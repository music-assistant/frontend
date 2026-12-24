import RcSaveStep from "@/components/room-correction/RcSaveStep.vue";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

describe("RcSaveStep", () => {
  it("leaves naming to the server when the name is left empty", async () => {
    const step = mount(RcSaveStep, {
      props: { playerName: "Living room", busy: false },
      global: { plugins: [i18n] },
    });
    await step.get("input").setValue("  ");
    await step.get("form").trigger("submit");

    expect(step.emitted("save")?.[0]).toEqual([null]);
  });
});
