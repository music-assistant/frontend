import MenuItemIcon from "@/components/MenuItemIcon.vue";
import { loadMdiFont, mdiFontState } from "@/composables/useMdiFont";
import { ListMusic, Puzzle } from "@lucide/vue";
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/composables/useMdiFont", async () => {
  const { ref } = await import("vue");
  return { loadMdiFont: vi.fn(), mdiFontState: ref("loading") };
});

beforeEach(() => {
  vi.mocked(loadMdiFont).mockClear();
  mdiFontState.value = "loading";
});

describe("MenuItemIcon", () => {
  it("draws a material design icon by its name, at the given size", () => {
    mdiFontState.value = "ready";
    const icon = mount(MenuItemIcon, {
      props: { icon: "mdi-chart-line", size: 22 },
    }).find("i");

    expect(icon.classes()).toEqual(
      expect.arrayContaining(["mdi", "mdi-chart-line"]),
    );
    expect(icon.classes()).not.toContain("invisible");
    expect(icon.attributes("style")).toContain("font-size: 22px");
    expect(icon.attributes("aria-hidden")).toBe("true");
  });

  it("keeps a named icon hidden until the font is there, or draws a neutral one", async () => {
    const wrapper = mount(MenuItemIcon, { props: { icon: "mdi-chart-line" } });

    expect(loadMdiFont).toHaveBeenCalled();
    expect(wrapper.find("i").classes()).toContain("invisible");

    mdiFontState.value = "failed";
    await wrapper.vm.$nextTick();

    expect(wrapper.find("i").exists()).toBe(false);
    expect(wrapper.findComponent(Puzzle).exists()).toBe(true);
  });

  it("draws an icon component without the font", () => {
    const wrapper = mount(MenuItemIcon, { props: { icon: ListMusic } });

    expect(wrapper.find("svg").exists()).toBe(true);
    expect(wrapper.find("i").exists()).toBe(false);
    expect(loadMdiFont).not.toHaveBeenCalled();
  });

  it("draws nothing without an icon", () => {
    expect(mount(MenuItemIcon).find("i, svg").exists()).toBe(false);
  });
});
