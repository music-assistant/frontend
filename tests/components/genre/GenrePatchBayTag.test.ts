import GenrePatchBayTag from "@/components/genre/GenrePatchBayTag.vue";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { GenreTag } from "@/plugins/api/interfaces";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { h } from "vue";
import { genreTag } from "../../fixtures/genreTag";

enableAutoUnmount(afterEach);

function mountTag(
  renamedTo: string | null = null,
  selected = false,
  overrides: Partial<GenreTag> = {},
) {
  return mount(TooltipProvider, {
    slots: {
      default: () =>
        h(GenrePatchBayTag, {
          tag: genreTag({ tag: "Rap", count: 3, ...overrides }),
          colour: "red",
          selected,
          dim: false,
          tooltip: "",
          renamedTo,
          vertical: false,
        }),
    },
  });
}

describe("GenrePatchBayTag", () => {
  it("shows the genre name only for a renamed tag", () => {
    expect(mountTag("Hip Hop").text()).toContain("→ Hip Hop");
    expect(mountTag().text()).not.toContain("→");
  });

  it("is pressed when selected and reports clicks and presses", async () => {
    const wrapper = mountTag(null, true);
    const tag = wrapper.findComponent(GenrePatchBayTag);

    expect(wrapper.find("button").attributes("aria-pressed")).toBe("true");
    await wrapper.find("button").trigger("pointerdown");
    await wrapper.find("button").trigger("click");

    expect(tag.emitted("press")).toHaveLength(1);
    expect(tag.emitted("click")).toHaveLength(1);
  });

  it("fades and dashes a source genre removed from the genre", () => {
    const removed = mountTag(null, false, {
      count: 0,
      excluded: { track: 0, album: 0, artist: 1 },
    });

    expect(removed.find("button").classes()).toEqual(
      expect.arrayContaining(["border-dashed", "opacity-50"]),
    );
    expect(mountTag().find("button").classes()).not.toContain("border-dashed");
  });
});
