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

  it.each([
    { state: "cached", complete: true },
    { state: "not cached", complete: false },
  ])(
    "shows a new image at once only when it is cached ($state)",
    async ({ complete }) => {
      const wrapper = mount(MediaImage, {
        props: { src: "first.jpg", placeholderSrc: "cover.png" },
      });
      const image = wrapper.get<HTMLImageElement>(".media-image__image");
      await image.trigger("load");
      Object.defineProperty(image.element, "complete", { value: complete });

      await wrapper.setProps({ src: "second.jpg" });

      const current = wrapper.get(".media-image__image");
      expect(current.attributes("src")).toBe("second.jpg");
      expect(current.classes("opacity-0")).toBe(!complete);
    },
  );
});
