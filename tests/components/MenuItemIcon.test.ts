import MenuItemIcon from "@/components/MenuItemIcon.vue";
import { ListMusic } from "@lucide/vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

describe("MenuItemIcon", () => {
  it("draws a material design icon by its name, at the given size", () => {
    const icon = mount(MenuItemIcon, {
      props: { icon: "mdi-chart-line", size: 22 },
    }).find("i");

    expect(icon.classes()).toEqual(
      expect.arrayContaining(["mdi", "mdi-chart-line"]),
    );
    expect(icon.attributes("style")).toContain("font-size: 22px");
    expect(icon.attributes("aria-hidden")).toBe("true");
  });

  it("draws an icon component", () => {
    const wrapper = mount(MenuItemIcon, { props: { icon: ListMusic } });

    expect(wrapper.find("svg").exists()).toBe(true);
    expect(wrapper.find("i").exists()).toBe(false);
  });

  it("draws nothing without an icon", () => {
    expect(mount(MenuItemIcon).find("i, svg").exists()).toBe(false);
  });
});
