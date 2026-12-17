import GuessTheSongSetup from "@/components/music-quiz/game-types/guess-the-song/GuessTheSongSetup.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

function mountConfig(includeSimilarMusic = false) {
  return mount(GuessTheSongSetup, {
    props: { includeSimilarMusic },
    global: {
      mocks: { $t: (key: string) => key },
    },
  });
}

// the select listboxes are portalled out of the wrapper, so tear them down even
// when an assertion fails
enableAutoUnmount(afterEach);

describe("GuessTheSongSetup", () => {
  it("builds a name-free discriminated create request", () => {
    const wrapper = mountConfig();
    expect(wrapper.find("#quiz-name").exists()).toBe(false);

    expect(wrapper.vm.buildRequest(["playlist:test"])).toEqual({
      quiz_type: "guess_the_song",
      answer_type: "multiple_choice",
      config: {
        round_count: 5,
        suggestion_count: 4,
        answer_duration: 30,
        difficulty: "normal",
        source_uris: ["playlist:test"],
        include_similar_music: false,
      },
    });
  });

  it("builds a request for a playlist and a genre together", () => {
    const wrapper = mountConfig(true);

    expect(
      wrapper.vm.buildRequest(["playlist:test", "genre:rock"]),
    ).toMatchObject({
      config: {
        source_uris: ["playlist:test", "genre:rock"],
        include_similar_music: true,
      },
    });
  });
});
