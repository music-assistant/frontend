import DetailHeroButton from "@/components/details/DetailHeroButton.vue";
import { Radio } from "@lucide/vue";
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/breakpoint", () => ({
  isPhoneSizedScreen: () => false,
}));

function mountButton(props = {}) {
  return mount(DetailHeroButton, {
    props: { icon: Radio, label: "Track radio", ...props },
    attachTo: document.body,
  });
}

function tooltip() {
  return document.querySelector('[data-slot="tooltip-content"]');
}

describe("DetailHeroButton", () => {
  it("renders the label as text and as the accessible name", () => {
    // the label always renders; a container query hides it on a compact hero
    const wrapper = mountButton();
    expect(wrapper.find(".detail-hero-button__label").text()).toBe(
      "Track radio",
    );
    expect(wrapper.get("button").attributes("aria-label")).toBe("Track radio");
    wrapper.unmount();
  });

  it("reports the pressed state only for a toggle", () => {
    const pressedState = (props = {}) => {
      const wrapper = mountButton(props);
      const state = wrapper.get("button").attributes("aria-pressed");
      wrapper.unmount();
      return state;
    };
    expect(pressedState()).toBeUndefined();
    expect(pressedState({ pressed: true })).toBe("true");
    expect(pressedState({ pressed: false })).toBe("false");
  });

  it("emits click", async () => {
    const wrapper = mountButton();
    await wrapper.get("button").trigger("click");
    expect(wrapper.emitted("click")).toHaveLength(1);
    wrapper.unmount();
  });

  it("names the button in a tooltip on focus while the label is hidden", async () => {
    // happy-dom has no layout, so the label has no width, as on a compact hero
    const wrapper = mountButton();
    await wrapper.get("button").trigger("focus");
    await flushPromises();
    expect(tooltip()?.textContent).toContain("Track radio");
    wrapper.unmount();
  });

  it("shows no tooltip while the label is visible", async () => {
    const wrapper = mountButton();
    Object.defineProperty(
      wrapper.get(".detail-hero-button__label").element,
      "offsetWidth",
      { value: 80 },
    );
    await wrapper.get("button").trigger("focus");
    await flushPromises();
    expect(tooltip()).toBeNull();
    wrapper.unmount();
  });
});
