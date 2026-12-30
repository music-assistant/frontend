import MusicQuizRoundResultBanner from "@/components/music-quiz/MusicQuizRoundResultBanner.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
  $t: (key: string, args?: unknown[]) =>
    args === undefined ? key : `${key}:${args.join(",")}`,
}));

const answer = { key: "answer", label: "Answer", correct: true, points: 100 };
const bonus = { key: "artist", label: "Artist", correct: false, points: 0 };

function mountBanner(
  results: (typeof answer)[],
  answered = true,
): ReturnType<typeof mount> {
  return mount(MusicQuizRoundResultBanner, { props: { results, answered } });
}

describe("MusicQuizRoundResultBanner", () => {
  it("says Correct! with the points won", () => {
    const wrapper = mountBanner([answer]);

    expect(wrapper.get("h2").text()).toBe("providers.music_quiz.correct");
    expect(wrapper.text()).toContain("providers.music_quiz.result_points:100");
    expect(wrapper.find("ul").exists()).toBe(false);
  });

  it("says Not this time without points for a wrong answer", () => {
    const wrapper = mountBanner([{ ...answer, correct: false, points: 0 }]);

    expect(wrapper.get("h2").text()).toBe(
      "providers.music_quiz.result_not_this_time",
    );
    expect(wrapper.text()).not.toContain("result_points");
  });

  it("says Time's up when the player didn't answer", () => {
    const wrapper = mountBanner([], false);

    expect(wrapper.get("h2").text()).toBe(
      "providers.music_quiz.result_times_up",
    );
    expect(wrapper.text()).toContain(
      "providers.music_quiz.result_missed_detail",
    );
  });

  it("lists the main answer and bonuses with the points added up", () => {
    const wrapper = mountBanner([
      answer,
      { ...bonus, correct: true, points: 50 },
    ]);

    expect(wrapper.findAll("li")).toHaveLength(2);
    expect(wrapper.text()).toContain("providers.music_quiz.result_points:150");
  });

  it("is not a live region itself", () => {
    const wrapper = mountBanner([answer]);

    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });

  it("renders nothing while an answer has no result yet", () => {
    const wrapper = mountBanner([]);

    expect(wrapper.find('[data-testid="round-result-banner"]').exists()).toBe(
      false,
    );
  });
});
