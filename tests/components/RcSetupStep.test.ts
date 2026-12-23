import RcSetupStep from "@/components/room-correction/RcSetupStep.vue";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

function mountStep(refusal: string | null = null) {
  const wrapper = mount(RcSetupStep, {
    props: { refusal, busy: false },
    global: { plugins: [i18n] },
  });
  const next = wrapper
    .findAll("button")
    .find((button) => button.text() === "Next")!;
  return { wrapper, next };
}

describe("RcSetupStep", () => {
  it("starts measuring the seat with both switches off by default", async () => {
    const { wrapper, next } = mountStep();

    await next.trigger("click");

    expect(wrapper.emitted("start")).toEqual([
      [{ mode: "seat", mono: false, keepRecordings: false }],
    ]);
  });

  it.each(["mono", "keepRecordings"])(
    "starts with %s once the user switches it on",
    async (option) => {
      const { wrapper, next } = mountStep();
      const names = ["mono", "keepRecordings"];

      await wrapper
        .findAll('[role="switch"]')
        [names.indexOf(option)].trigger("click");
      await next.trigger("click");

      expect(wrapper.emitted("start")).toEqual([
        [{ mode: "seat", mono: false, keepRecordings: false, [option]: true }],
      ]);
    },
  );

  it("shows why the server refused to start, in place", () => {
    const { wrapper } = mountStep(
      "This speaker plays in a group. Ungroup it first.",
    );

    expect(wrapper.get('[role="alert"]').text()).toBe(
      "This speaker plays in a group. Ungroup it first.",
    );
  });
});
