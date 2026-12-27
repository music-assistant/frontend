import { useScrollFade } from "@/composables/useScrollFade";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick, useTemplateRef } from "vue";

enableAutoUnmount(afterEach);

const ROW_WIDTH = 200;

const Row = defineComponent({
  setup() {
    const fade = useScrollFade(useTemplateRef<HTMLElement>("row"));
    return { fade };
  },
  template: '<div ref="row" :class="fade" />',
});

// lays the row out as `contentWidth` wide and scrolled to `scrollLeft`
async function scrollTo(contentWidth: number, scrollLeft: number) {
  const wrapper = mount(Row, { attachTo: document.body });
  // the scroll listener is on the row once it is rendered
  await nextTick();
  const row = wrapper.element as HTMLElement;
  Object.defineProperties(row, {
    clientWidth: { value: ROW_WIDTH },
    scrollWidth: { value: contentWidth },
    scrollLeft: { value: scrollLeft },
  });
  row.dispatchEvent(new Event("scroll"));
  await nextTick();
  return wrapper.classes().join(" ");
}

describe("useScrollFade", () => {
  it("measures again when what is in the row changes", async () => {
    const wrapper = mount(Row, { attachTo: document.body });
    await nextTick();
    const row = wrapper.element as HTMLElement;
    Object.defineProperties(row, {
      clientWidth: { value: ROW_WIDTH },
      scrollWidth: { value: 500 },
    });

    row.append(document.createElement("button"));
    await vi.waitFor(() =>
      expect(wrapper.classes().join(" ")).toContain("to_right,black_calc"),
    );
  });

  it("leaves a row that fits alone", async () => {
    expect(await scrollTo(ROW_WIDTH, 0)).toBe("");
  });

  it("fades the end of a row with more past it", async () => {
    expect(await scrollTo(500, 0)).toContain("to_right,black_calc");
  });

  it("fades both edges of a row scrolled to its middle", async () => {
    expect(await scrollTo(500, 100)).toContain("to_right,transparent");
  });

  it("fades the start of a row scrolled to its end", async () => {
    expect(await scrollTo(500, 300)).toContain("to_left,black_calc");
  });
});
