import { useScrollFade } from "@/composables/useScrollFade";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, nextTick, useTemplateRef } from "vue";

enableAutoUnmount(afterEach);

describe("useScrollFade down a list", () => {
  const LIST_HEIGHT = 200;
  const List = defineComponent({
    setup() {
      const fade = useScrollFade(useTemplateRef<HTMLElement>("list"), "y");
      return { fade };
    },
    template: '<div ref="list" :class="fade" />',
  });

  async function scrollDown(contentHeight: number, scrollTop: number) {
    const wrapper = mount(List, { attachTo: document.body });
    await nextTick();
    const list = wrapper.element as HTMLElement;
    Object.defineProperties(list, {
      clientHeight: { value: LIST_HEIGHT },
      scrollHeight: { value: contentHeight },
      scrollTop: { value: scrollTop },
    });
    list.dispatchEvent(new Event("scroll"));
    await nextTick();
    return wrapper.classes().join(" ");
  }

  it("leaves a list that fits alone", async () => {
    expect(await scrollDown(LIST_HEIGHT, 0)).toBe("");
  });

  it("fades the bottom only while more is below", async () => {
    expect(await scrollDown(500, 0)).toContain("to_bottom,black_calc");
    expect(await scrollDown(500, 300)).toContain("to_top,black_calc");
  });
});
