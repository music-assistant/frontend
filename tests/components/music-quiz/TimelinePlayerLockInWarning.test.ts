import TimelinePlayerAnswer from "@/components/music-quiz/answer-types/timeline/TimelinePlayerAnswer.vue";
import type { MusicQuizTimelinePersonalizedState } from "@/composables/music-quiz/useMusicQuiz";
import {
  baseRound,
  baseState,
  stateWithAnswer,
} from "./timelinePlayerFixtures";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("@/helpers/utils", () => ({
  getMediaImageUrl: (url: string) => url,
}));

const SONG = '[data-testid="timeline-drag-song"]';
const LOCK_IN = '[data-testid="timeline-lock-in"]';
const HURRY = '[data-testid="timeline-lock-in-hurry"]';
const NOT_LOCKED_IN = '[data-testid="timeline-not-locked-in"]';
const ANSWER_SECONDS = 30;

let wrapper: VueWrapper | undefined;

beforeEach(() => {
  // Only the countdown's clock is faked, so flushPromises keeps working.
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.useRealTimers();
});

async function mountWithPickedSpot() {
  const currentRound = {
    ...baseRound,
    deadline: Date.now() / 1000 + ANSWER_SECONDS,
  };
  wrapper = mount(TimelinePlayerAnswer, {
    attachTo: document.body,
    props: {
      state: { ...baseState, current_round: currentRound },
      currentRound,
      busy: false,
    },
  });
  await wrapper.get(SONG).trigger("keydown", { key: "ArrowDown" });
  await flushPromises();
  return { wrapper, currentRound };
}

describe("Timeline lock-in warning", () => {
  it("warns about a picked spot only in the last seconds", async () => {
    const { wrapper } = await mountWithPickedSpot();

    expect(wrapper.get(HURRY).text()).toBe("");
    expect(wrapper.get(LOCK_IN).attributes("class")).not.toContain(
      "bg-warning",
    );

    vi.advanceTimersByTime((ANSWER_SECONDS - 6) * 1000);
    await flushPromises();
    expect(wrapper.get(HURRY).text()).toBe("");

    vi.advanceTimersByTime(1000);
    await flushPromises();
    expect(wrapper.get(HURRY).text()).toBe(
      "providers.music_quiz.timeline_lock_in_hurry",
    );
    expect(wrapper.get(HURRY).attributes("role")).toBe("status");
    expect(wrapper.get(LOCK_IN).attributes("class")).toContain("bg-warning");
  });

  it("explains at reveal that a picked spot was not locked in", async () => {
    const { wrapper, currentRound } = await mountWithPickedSpot();

    await wrapper.setProps({
      state: { ...baseState, phase: "reveal", current_round: currentRound },
    });

    expect(wrapper.get(NOT_LOCKED_IN).text()).toBe(
      "providers.music_quiz.timeline_not_locked_in",
    );
  });

  it("adds no note at reveal when the spot was locked in", async () => {
    const { wrapper, currentRound } = await mountWithPickedSpot();
    await wrapper.get(LOCK_IN).trigger("click");

    const answered = stateWithAnswer([], true);
    await wrapper.setProps({
      state: {
        ...answered,
        phase: "reveal",
        current_round: currentRound,
      } satisfies MusicQuizTimelinePersonalizedState,
    });

    expect(wrapper.find(NOT_LOCKED_IN).exists()).toBe(false);
  });
});
