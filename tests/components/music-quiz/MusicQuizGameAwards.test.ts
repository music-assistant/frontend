import MusicQuizGameAwards from "@/components/music-quiz/MusicQuizGameAwards.vue";
import type { MusicQuizAward } from "@/composables/music-quiz/useMusicQuiz";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

const awards: MusicQuizAward[] = [
  { kind: "fastest", names: ["Ana"], value: 1.84 },
  { kind: "most_correct", names: ["Ana", "Ben"], value: 4 },
  { kind: "streak", names: ["Ben"], value: 3 },
  { kind: "closest_call", names: ["Cleo"], value: 0.42 },
];

describe("MusicQuizGameAwards", () => {
  it("shows each award with its winners and value", () => {
    const wrapper = mount(MusicQuizGameAwards, { props: { awards } });

    expect(
      wrapper.findAll("li").map((item) =>
        item
          .findAll("span, strong")
          .map((part) => part.text())
          .filter(Boolean),
      ),
    ).toEqual([
      ["Fastest answer", "Ana", "1.8s"],
      ["Most correct", "Ana and Ben", "4 correct"],
      ["Longest streak", "Ben", "3 in a row"],
      ["Closest call", "Cleo", "0.4s to spare"],
    ]);
  });
});
