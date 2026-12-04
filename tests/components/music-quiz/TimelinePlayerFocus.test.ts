import TimelinePlayerAnswer from "@/components/music-quiz/answer-types/timeline/TimelinePlayerAnswer.vue";
import type { MusicQuizTimelineRound } from "@/composables/music-quiz/useMusicQuiz";
import {
  anchor,
  baseRound,
  baseState,
  bonusRound,
  stateWithAnswer,
} from "./timelinePlayerFixtures";
import { mount, shallowMount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("@/helpers/utils", () => ({
  getMediaImageUrl: (url: string) => url,
}));

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockReset();
  // scrollIntoView would scroll the page itself too (sliding the top bar
  // away on phones), so it must never be used.
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: scrollIntoView,
  });
  setReducedMotion(false);
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("Timeline player focus", () => {
  it("does not steal focus or scroll when restoring a locked answer", () => {
    const area = scrollArea(document.body);
    const wrapper = shallowMount(TimelinePlayerAnswer, {
      attachTo: area.element,
      props: {
        state: stateWithAnswer([], true),
        currentRound: baseRound,
        busy: false,
      },
    });

    expect(area.scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("moves and focuses bonus controls at the chosen boundary", async () => {
    const longRound = {
      ...bonusRound,
      timeline: Array.from({ length: 100 }, (_, index) => ({
        ...anchor,
        entry_id: `entry-${index}`,
        release_year: 1900 + index,
        title: `Song ${index}`,
        track_uri: `library://track/${index}`,
        is_anchor: index === 0,
      })),
    } satisfies MusicQuizTimelineRound;
    const answeredState = stateWithAnswer();
    if (!answeredState.you.answer) throw new Error("Expected fixture answer");
    answeredState.you.answer.previous_entry_id = "entry-99";
    const page = scrollArea(document.body);
    const area = scrollArea(page.element);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        return rect(
          this.dataset.testid === "timeline-post-placement" ? 900 : 0,
        );
      },
    );
    const wrapper = mount(TimelinePlayerAnswer, {
      attachTo: area.element,
      props: {
        state: baseState,
        currentRound: longRound,
        busy: false,
      },
      global: {
        stubs: {
          MusicQuizCountdown: true,
          TimelineProgress: true,
        },
      },
    });

    await wrapper.setProps({
      state: answeredState,
      busy: true,
    });
    await nextTick();
    expect(area.scrollTo).not.toHaveBeenCalled();

    await wrapper.setProps({ busy: false });
    await nextTick();

    const controls = wrapper.get('[data-testid="timeline-post-placement"]');
    const selectedButton = wrapper.get('button[data-selected="true"]');
    const selectedBoundary = selectedButton.element.closest("li");
    expect(selectedBoundary?.contains(controls.element)).toBe(true);
    expect(
      selectedButton.element.compareDocumentPosition(controls.element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(document.activeElement).toBe(wrapper.get("input").element);
    // Only the nearest scroll area moves, not the page around it.
    expect(area.scrollTo).toHaveBeenCalledWith({
      top: 850,
      behavior: "smooth",
    });
    expect(page.scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("focuses the next action without smooth scrolling when motion is reduced", async () => {
    setReducedMotion(true);
    const artistAnswer = {
      action: "bonus_text",
      bonus_type: "artist",
      value: "Massive Attack",
    } as const;
    const area = scrollArea(document.body);
    const wrapper = mount(TimelinePlayerAnswer, {
      attachTo: area.element,
      props: {
        state: stateWithAnswer(),
        currentRound: bonusRound,
        busy: false,
      },
      global: {
        stubs: {
          MusicQuizCountdown: true,
          TimelineProgress: true,
        },
      },
    });

    await wrapper.setProps({
      state: stateWithAnswer([artistAnswer]),
      busy: true,
    });
    await nextTick();
    expect(area.scrollTo).not.toHaveBeenCalled();

    await wrapper.setProps({ busy: false });
    await nextTick();

    expect((document.activeElement as HTMLElement).textContent).toContain(
      "Title A",
    );
    expect(area.scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "auto" }),
    );
    expect(scrollIntoView).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("focuses bonus controls when nothing can scroll", async () => {
    const wrapper = mount(TimelinePlayerAnswer, {
      attachTo: document.body,
      props: {
        state: baseState,
        currentRound: bonusRound,
        busy: false,
      },
      global: {
        stubs: {
          MusicQuizCountdown: true,
          TimelineProgress: true,
        },
      },
    });

    await wrapper.setProps({ state: stateWithAnswer() });
    await nextTick();

    expect(document.activeElement).toBe(wrapper.get("input").element);
    expect(scrollIntoView).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

/** A scrollable box, like the stage's scroll area or the page around it. */
function scrollArea(parent: HTMLElement) {
  const element = document.createElement("div");
  element.style.overflowY = "auto";
  Object.defineProperty(element, "scrollHeight", { value: 2000 });
  Object.defineProperty(element, "clientHeight", { value: 500 });
  element.scrollTop = 50;
  element.getBoundingClientRect = () => rect(100);
  const scrollTo = vi.fn();
  element.scrollTo = scrollTo;
  parent.appendChild(element);
  return { element, scrollTo };
}

function rect(top: number): DOMRect {
  return {
    top,
    bottom: top,
    left: 0,
    right: 0,
    width: 0,
    height: 0,
    x: 0,
    y: top,
    toJSON: () => ({}),
  };
}

function setReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockReturnValue({
      matches,
      media: "(prefers-reduced-motion: reduce)",
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}
