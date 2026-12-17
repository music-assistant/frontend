import SendspinSyncSteps from "@/components/sendspin-sync/SendspinSyncSteps.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

const KEYS = "providers.sendspin.calibration.steps";

function mountSteps(current: "pick" | "measure" | "results") {
  return mount(SendspinSyncSteps, {
    props: { current },
    global: { mocks: { $t: (key: string) => key } },
  });
}

describe("SendspinSyncSteps", () => {
  it("lists the three steps in order", () => {
    const steps = mountSteps("pick").findAll("li");

    expect(steps.map((step) => step.text())).toEqual([
      expect.stringContaining(`${KEYS}.pick`),
      expect.stringContaining(`${KEYS}.measure`),
      expect.stringContaining(`${KEYS}.results`),
    ]);
  });

  it("marks only the current step as current", () => {
    const steps = mountSteps("measure").findAll("li");

    expect(steps.map((step) => step.attributes("aria-current"))).toEqual([
      undefined,
      "step",
      undefined,
    ]);
  });

  it("shows the steps before the current one as done", () => {
    const steps = mountSteps("results").findAll("li");

    // a done step trades its number for a check
    expect(steps[0].find("svg").exists()).toBe(true);
    expect(steps[1].find("svg").exists()).toBe(true);
    expect(steps[2].find("svg").exists()).toBe(false);
    expect(steps[2].text()).toContain("3");
  });
});
