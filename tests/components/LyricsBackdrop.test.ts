import LyricsBackdrop from "@/components/LyricsBackdrop.vue";
import { PlaybackState } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { preferences, storeMock } = vi.hoisted(() => ({
  preferences: {} as Record<string, unknown>,
  storeMock: {
    activePlayerQueue: { state: "playing" as PlaybackState },
  },
}));

vi.mock("@/composables/userPreferences", async () => {
  const { computed } = await import("vue");
  return {
    useUserPreferences: () => ({
      getPreference: <T>(key: string, defaultValue: T) =>
        computed<T>(() =>
          key in preferences ? (preferences[key] as T) : defaultValue,
        ),
    }),
  };
});

vi.mock("@/plugins/store", () => ({ store: storeMock }));

beforeEach(() => {
  delete preferences.lyrics_ambient_motion;
  storeMock.activePlayerQueue.state = PlaybackState.PLAYING;
});

describe("LyricsBackdrop", () => {
  it("shows the blurred cover, colour pools and shade", () => {
    const wrapper = mount(LyricsBackdrop, {
      props: {
        image: "https://example.test/cover.jpg",
        palette: {
          primary: [255, 0, 0],
          accent: [0, 0, 255],
          background_dark: [10, 10, 10],
          background_light: [240, 240, 240],
          on_dark: [255, 255, 255],
          on_light: [0, 0, 0],
        },
      },
    });

    expect(wrapper.find(".stage-art").attributes("style")).toContain(
      "https://example.test/cover.jpg",
    );
    expect(wrapper.find(".stage-wash").exists()).toBe(true);
    expect(wrapper.find(".stage-shade").exists()).toBe(true);
    expect(wrapper.classes()).not.toContain("stage--still");
  });

  it("stops drifting when paused or ambient motion is off", () => {
    storeMock.activePlayerQueue.state = PlaybackState.PAUSED;
    const paused = mount(LyricsBackdrop, {
      props: { image: "https://example.test/cover.jpg" },
    });
    expect(paused.classes()).toContain("stage--still");

    preferences.lyrics_ambient_motion = false;
    storeMock.activePlayerQueue.state = PlaybackState.PLAYING;
    const still = mount(LyricsBackdrop, {
      props: { image: "https://example.test/cover.jpg" },
    });
    expect(still.classes()).toContain("stage--still");
  });
});
