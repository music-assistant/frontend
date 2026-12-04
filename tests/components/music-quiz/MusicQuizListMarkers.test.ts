import MultipleChoiceProgress from "@/components/music-quiz/answer-types/multiple-choice/MultipleChoiceProgress.vue";
import TimelineDisplay from "@/components/music-quiz/answer-types/timeline/TimelineDisplay.vue";
import TimelineProgress from "@/components/music-quiz/answer-types/timeline/TimelineProgress.vue";
import type {
  MusicQuizTimelineEntry,
  MusicQuizTimelinePlayer,
} from "@/composables/music-quiz/useMusicQuiz";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("@/helpers/utils", () => ({
  getMediaImageUrl: (url: string) => url,
}));

const player: MusicQuizTimelinePlayer = {
  name: "Alice",
  score: 0,
  ready: false,
  answered: false,
  active_from_round: 1,
  placed: false,
  artist_bonus_answered: false,
  title_bonus_answered: false,
};
const entry: MusicQuizTimelineEntry = {
  entry_id: "anchor",
  release_year: 1990,
  title: "Anchor",
  artist: "Artist",
  track_uri: "library://track/anchor",
  image_url: null,
  is_anchor: true,
};

// the app loads no CSS reset, so a list keeps its browser markers unless told not to
describe("Music Quiz lists", () => {
  it.each([
    {
      name: "the answers progress",
      mountList: () =>
        mount(MultipleChoiceProgress, {
          props: { statuses: [player], answeredCount: 0 },
        }),
    },
    {
      name: "the Timeline round progress",
      mountList: () =>
        mount(TimelineProgress, { props: { statuses: [player] } }),
    },
    {
      name: "the Timeline",
      mountList: () => mount(TimelineDisplay, { props: { entries: [entry] } }),
    },
  ])("draws $name without markers", ({ mountList }) => {
    const wrapper = mountList();
    const lists = wrapper.findAll("ul, ol");

    expect(lists.length).toBeGreaterThan(0);
    expect(lists.every((list) => list.classes("list-none"))).toBe(true);
    wrapper.unmount();
  });
});
