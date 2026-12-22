import ShowArtwork from "@/components/ai-radio/ShowArtwork.vue";
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import {
  ImageType,
  MediaType,
  type MediaItemImage,
  type Playlist,
} from "@/plugins/api/interfaces";
import { Sparkles } from "@lucide/vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/api", () => {
  const api = { baseUrl: "http://ma.local" };
  return { default: api, api };
});

const coverImage: MediaItemImage = {
  type: ImageType.THUMB,
  path: "https://example.com/cover.jpg",
  provider: "library",
  remotely_accessible: true,
};

const uploadedImage: MediaItemImage = {
  type: ImageType.THUMB,
  path: "custom_images/ai_radio.party_host_pirates.png",
  provider: "builtin",
  remotely_accessible: false,
  proxy_id: "abc123",
};

const renderArtwork = (props: InstanceType<typeof ShowArtwork>["$props"]) =>
  mount(ShowArtwork, { props, shallow: true });

describe("ShowArtwork", () => {
  it("shows the AI Radio icon while the show's playlist is unknown", () => {
    const wrapper = renderArtwork({});

    expect(wrapper.findComponent(Sparkles).exists()).toBe(true);
    expect(wrapper.find("img").exists()).toBe(false);
  });

  it("shows the AI Radio icon when the show's playlist has no artwork", () => {
    const wrapper = renderArtwork({ playlist: playlist([]) });

    expect(wrapper.findComponent(Sparkles).exists()).toBe(true);
    expect(wrapper.findComponent(MediaItemThumb).exists()).toBe(false);
  });

  it("shows the playlist's artwork when it has some", () => {
    const wrapper = renderArtwork({ playlist: playlist([coverImage]) });

    expect(wrapper.findComponent(MediaItemThumb).exists()).toBe(true);
    expect(wrapper.findComponent(Sparkles).exists()).toBe(false);
  });

  it("prefers the uploaded picture over the playlist's artwork", () => {
    const wrapper = renderArtwork({
      image: uploadedImage,
      playlist: playlist([coverImage]),
    });

    expect(wrapper.get("img").attributes("src")).toBe(
      "http://ma.local/imageproxy/abc123?size=512",
    );
    expect(wrapper.findComponent(MediaItemThumb).exists()).toBe(false);
    expect(wrapper.findComponent(Sparkles).exists()).toBe(false);
  });
});

function playlist(images: MediaItemImage[]): Playlist {
  return {
    item_id: "42",
    provider: "library",
    name: "Pirate songs",
    media_type: MediaType.PLAYLIST,
    metadata: { images },
  } as unknown as Playlist;
}
