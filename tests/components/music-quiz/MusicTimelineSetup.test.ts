import MusicTimelineSetup from "@/components/music-quiz/game-types/music-timeline/MusicTimelineSetup.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pickSelectOption } from "../../fixtures/rekaSelect";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

const mountTimeline = (
  props: Partial<InstanceType<typeof MusicTimelineSetup>["$props"]> = {},
) =>
  mount(MusicTimelineSetup, {
    props: { includeSimilarMusic: false, ...props },
    global: {
      mocks: { $t: (key: string) => key },
    },
  });

// the select listboxes are portalled out of the wrapper, so tear them down even
// when an assertion fails
enableAutoUnmount(afterEach);

describe("MusicTimelineSetup", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("builds only the Music Timeline configuration fields", () => {
    const wrapper = mountTimeline();

    expect(wrapper.text()).not.toContain("providers.music_quiz.difficulty");
    expect(wrapper.text()).not.toContain("providers.music_quiz.answer_choices");
    expect(wrapper.find("#music-timeline-name").exists()).toBe(false);

    expect(wrapper.vm.buildRequest(["playlist:test"])).toEqual({
      quiz_type: "music_timeline",
      answer_type: "timeline",
      config: {
        round_count: 5,
        answer_duration: 30,
        source_uris: ["playlist:test"],
        include_similar_music: false,
        artist_bonus_mode: "off",
        title_bonus_mode: "off",
      },
    });
  });

  it("keeps bonus modes independent without adding a name", async () => {
    const wrapper = mountTimeline({ includeSimilarMusic: true });

    await pickSelectOption(
      wrapper,
      "#music-timeline-artist-bonus",
      "providers.music_quiz.timeline_bonus_free_text",
    );
    await pickSelectOption(
      wrapper,
      "#music-timeline-title-bonus",
      "providers.music_quiz.timeline_bonus_multiple_choice",
    );

    const request = wrapper.vm.buildRequest(["playlist:test"]);
    expect(request).toMatchObject({
      config: {
        include_similar_music: true,
        artist_bonus_mode: "free_text",
        title_bonus_mode: "multiple_choice",
      },
    });
    expect(request).not.toHaveProperty("config.name");
  });
});
