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
    const wrapper = mountSummary(timelineRequest(count));

    expect(wrapper.findAll("dd > span")[2]?.text()).toBe(
      `${expected} · Artist bonus: Off · Title bonus: Off`,
    );
  });

  it("groups each term with its description, the Change button inside it", () => {
    const wrapper = mountSummary(timelineRequest(5));

    const rows = wrapper.findAll("dl > div");
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      expect(
        Array.from(row.element.children).map((child) => child.tagName),
      ).toEqual(["DT", "DD"]);
      expect(row.get("dd button").text()).toBe("Change");
    }
  });
});

function mountSummary(request: MusicQuizCreateRequest) {
  return mount(MusicQuizSetupSummary, {
    props: {
      game: TIMELINE,
      request,
      musicNames: ["Summer hits"],
      playsOn: "Kitchen",
    },
  });
}
