import { SlideDots } from "@/components/ui/slide-dots";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

const labels = ["Show one", "Show two", "Show three"];

describe("SlideDots", () => {
  it("renders one labelled dot per label and marks the active one", () => {
    const wrapper = mount(SlideDots, { props: { labels, modelValue: 1 } });

    const dots = wrapper.findAll("button");
    expect(dots.map((dot) => dot.attributes("aria-label"))).toEqual(labels);
    expect(dots.map((dot) => dot.attributes("aria-current"))).toEqual([
      "false",
      "true",
      "false",
    ]);
  });

  it("emits the index of the clicked dot, also for the one shown", async () => {
    const wrapper = mount(SlideDots, { props: { labels, modelValue: 0 } });
    const dots = wrapper.findAll("button");

    await dots[2].trigger("click");
    await dots[0].trigger("click");

    expect(wrapper.emitted("update:modelValue")).toEqual([[2], [0]]);
  });
});
