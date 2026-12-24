import { SlideDots } from "@/components/ui/slide-dots";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

const labels = ["Show one", "Show two"];

const dotClasses = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll("button span").map((dot) => dot.classes());

describe("SlideDots variants", () => {
  it("draws the dots not shown in muted grey by default", () => {
    const wrapper = mount(SlideDots, { props: { labels, modelValue: 0 } });

    const [shown, other] = dotClasses(wrapper);
    expect(shown).toContain("bg-primary");
    expect(other).toContain("bg-muted-foreground/40");
  });

  it("draws them in white on dark artwork, keeping the primary pill", () => {
    const wrapper = mount(SlideDots, {
      props: { labels, modelValue: 0, variant: "on-dark" },
    });

    const [shown, other] = dotClasses(wrapper);
    expect(shown).toContain("bg-primary");
    expect(other).toContain("bg-white/45");
    expect(other).not.toContain("bg-muted-foreground/40");
  });
});
