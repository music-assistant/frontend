import MusicQuizSetupSummary from "@/components/music-quiz/MusicQuizSetupSummary.vue";
import { MUSIC_QUIZ_GAME_TYPES } from "@/components/music-quiz/game_types";
import type { MusicQuizCreateRequest } from "@/composables/music-quiz/useMusicQuiz";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TIMELINE = MUSIC_QUIZ_GAME_TYPES.find(
  (type) => type.id === "music_timeline",
)!;

function timelineRequest(count: number): MusicQuizCreateRequest {
  return {
    quiz_type: "music_timeline",
    answer_type: "timeline",
    config: {
      round_count: count,
      answer_duration: count,
      source_uris: ["library://playlist/1"],
      include_similar_music: false,
      artist_bonus_mode: "off",
      title_bonus_mode: "off",
    },
  };
}

describe("MusicQuizSetupSummary", () => {
  const initialLocale = i18n.global.locale.value;
  beforeAll(() => {
    i18n.global.locale.value = "en";
  });
  afterAll(() => {
    i18n.global.locale.value = initialLocale;
  });

  it.each([
    [1, "1 round · 1 second to answer"],
    [2, "2 rounds · 2 seconds to answer"],
  ])("counts %i in the rules", (count, expected) => {
    const wrapper = mount(MusicQuizSetupSummary, {
      props: {
        game: TIMELINE,
        request: timelineRequest(count),
        musicNames: ["Summer hits"],
        playsOn: "Kitchen",
      },
    });

    expect(wrapper.findAll("dd")[2]?.text()).toMatch(
      new RegExp(`^${expected}`),
    );
  });
});
