import MediaImage from "@/components/MediaImage.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

describe("MediaImage", () => {
  it("shows its placeholder until the image loads", async () => {
    const wrapper = mount(MediaImage, {
      props: {
        src: "artwork.jpg",
        alt: "Album artwork",
        placeholderSrc: "cover.png",
        fit: "contain",
      },
      slots: { placeholder: '<span data-testid="placeholder" />' },
    });

    expect(wrapper.get(".media-image__placeholder").attributes("src")).toBe(
      "cover.png",
    );
    expect(wrapper.get(".media-image__image").attributes("alt")).toBe(
      "Album artwork",
    );
    expect(wrapper.find('[data-testid="placeholder"]').exists()).toBe(true);

    await wrapper.get(".media-image__image").trigger("load");

    // placeholder stays in the DOM to fade out (opacity-0), not removed instantly
    expect(wrapper.get(".media-image__placeholder").classes()).toContain(
      "opacity-0",
    );
    expect(wrapper.find('[data-testid="placeholder"]').exists()).toBe(false);
    expect(wrapper.emitted("load")).toHaveLength(1);
  });

  it("hides a loading slot after an image error", async () => {
    const wrapper = mount(MediaImage, {
      props: { src: "missing.jpg" },
      slots: { placeholder: '<span data-testid="placeholder" />' },
    });

    expect(wrapper.find('[data-testid="placeholder"]').exists()).toBe(true);

    await wrapper.get(".media-image__image").trigger("error");

    expect(wrapper.find('[data-testid="placeholder"]').exists()).toBe(false);
    expect(wrapper.emitted("error")).toHaveLength(1);
  });

  it("resets image loading state when the source changes", async () => {
    const wrapper = mount(MediaImage, {
      props: {
        src: "first.jpg",
        placeholderSrc: "cover.png",
      },
    });
    await wrapper.get(".media-image__image").trigger("load");

    await wrapper.setProps({ src: "second.jpg" });

    expect(wrapper.get(".media-image__image").attributes("src")).toBe(
      "second.jpg",
    );
    expect(wrapper.find(".media-image__placeholder").exists()).toBe(true);
  });
});
