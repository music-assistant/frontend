/**
 * The thumbnail's stand-in for missing artwork: the media type's menu icon,
 * while real artwork and an explicit fallback keep their image.
 */
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import {
  ImageType,
  MediaType,
  type MediaItemType,
  type QueueItem,
} from "@/plugins/api/interfaces";
import { Disc3, Folder, Music2 } from "@lucide/vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { album } from "../fixtures/album";
import { queueItem } from "../fixtures/queueItem";
import { track } from "../fixtures/track";

vi.mock("@/plugins/api", () => {
  const api = { providers: {}, providerManifests: {} };
  return { api, default: api };
});

// the icon composable reads vuetify's theme, which a bare mount has none of
vi.mock("@/composables/useProviderIcon", async () => {
  const { ref } = await import("vue");
  return { useProviderIcon: () => ({ iconDataUri: ref(null) }) };
});

vi.mock("@/composables/useThemePreference", async () => {
  const { ref } = await import("vue");
  return { isDark: ref(false) };
});

vi.mock("@/components/QualityDetailsBtn.vue", () => ({
  default: {},
  imgCoverDark: "cover_dark.png",
  imgCoverLight: "cover_light.png",
}));

// a data uri keeps the cover out of the image proxy
const COVER = "data:image/png;base64,iVBORw0KGgo=";
const FALLBACK = "fallback.png";

function mountThumb(
  item: MediaItemType | QueueItem,
  fallback?: string,
  size: string | number = "100%",
) {
  return mount(MediaItemThumb, {
    props: { item, fallback, size },
  });
}

describe("MediaItemThumb", () => {
  it("shows the media type's menu icon for an item without artwork", () => {
    const wrapper = mountThumb(album());

    expect(wrapper.findComponent(Disc3).exists()).toBe(true);
    expect(wrapper.get(".media-item-thumb").attributes("role")).toBe("img");
    expect(wrapper.get(".media-image__placeholder").attributes("src")).toBe(
      "cover_light.png",
    );
    expect(wrapper.find(".media-item-thumb img[loading='lazy']").exists()).toBe(
      true,
    );
    expect(wrapper.find(".media-item-thumb img[alt='']").exists()).toBe(true);
  });

  it("shows the icon of a queue item's media item", () => {
    const wrapper = mountThumb(queueItem({ media_item: track() }));

    expect(wrapper.findComponent(Music2).exists()).toBe(true);
  });

  it("shows the artwork without an icon when there is some", async () => {
    const wrapper = mountThumb(
      album({
        metadata: {
          images: [
            {
              type: ImageType.THUMB,
              path: COVER,
              provider: "builtin",
              remotely_accessible: true,
            },
          ],
        },
      }),
    );

    const image = wrapper.get(".media-image__image");
    expect(image.attributes("src")).toBe(COVER);
    expect(image.classes()).toContain("opacity-0");
    await image.trigger("load");
    expect(image.classes()).not.toContain("opacity-0");
    // placeholder stays in DOM to fade out, not removed instantly
    expect(wrapper.get(".media-image__placeholder").classes()).toContain(
      "opacity-0",
    );
    expect(wrapper.findComponent(Disc3).exists()).toBe(false);
  });

  it("restores the loading cover when the artwork changes", async () => {
    const wrapper = mountThumb(
      album({
        metadata: {
          images: [
            {
              type: ImageType.THUMB,
              path: COVER,
              provider: "builtin",
              remotely_accessible: true,
            },
          ],
        },
      }),
    );
    const cover = wrapper.get(".media-image__image");
    await cover.trigger("load");
    Object.defineProperty(cover.element, "complete", { value: false });

    await wrapper.setProps({
      item: album({
        metadata: {
          images: [
            {
              type: ImageType.THUMB,
              path: FALLBACK,
              provider: "builtin",
              remotely_accessible: true,
            },
          ],
        },
      }),
    });

    const image = wrapper.get(".media-image__image");
    expect(image.attributes("src")).toBe(FALLBACK);
    expect(image.classes()).toContain("opacity-0");
    expect(wrapper.find(".media-image__placeholder").exists()).toBe(true);
  });

  it("shows the folder icon for a folder", () => {
    const folder = {
      ...album(),
      media_type: MediaType.FOLDER,
    } as unknown as MediaItemType;
    const wrapper = mountThumb(folder);

    expect(wrapper.findComponent(Folder).exists()).toBe(true);
  });

  it("prefers the given fallback image over the icon", () => {
    const wrapper = mountThumb(album(), FALLBACK);

    expect(wrapper.get(".media-image__image").attributes("src")).toBe(FALLBACK);
    expect(wrapper.findComponent(Disc3).exists()).toBe(false);
  });

  it("keeps square sizing and rounded corners configurable", () => {
    const wrapper = mount(MediaItemThumb, {
      props: { item: album(), size: 50, rounded: false },
    });
    const thumb = wrapper.get(".media-item-thumb");

    expect(thumb.classes()).toContain("aspect-square");
    expect(thumb.classes()).toContain("max-h-full");
    expect(thumb.classes()).toContain("max-w-full");
    expect(thumb.classes()).not.toContain("rounded");
    expect(thumb.attributes("style")).toContain("width: 50px");
    expect(thumb.attributes("style")).toContain("height: 50px");

    const stringSizedWrapper = mount(MediaItemThumb, {
      props: { item: album(), size: "50" },
    });
    expect(
      stringSizedWrapper.get(".media-item-thumb").attributes("style"),
    ).toContain("width: 50px");
  });
});
