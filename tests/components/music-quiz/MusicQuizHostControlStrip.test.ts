import MusicQuizHostControlStrip from "@/components/music-quiz/MusicQuizHostControlStrip.vue";
import type {
  MusicQuizGuessTheSongHostState,
  MusicQuizGuessTheSongRound,
  MusicQuizMultipleChoicePlayer,
  MusicQuizPhase,
  MusicQuizTriviaHostState,
  MusicQuizTriviaRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown[] = []) => {
    const message =
      (
        {
          "providers.music_quiz.start": "Start Quiz",
          "providers.music_quiz.start_now_countdown": "Start now · {0}",
          "providers.music_quiz.start_now_waiting": "Start now · Waiting…",
          "providers.music_quiz.end_game": "End game",
          "providers.music_quiz.next": "Next Round",
          "providers.music_quiz.finish": "Finish Quiz",
          "providers.music_quiz.next_round_countdown": "Next Round · {0}",
          "providers.music_quiz.finish_quiz_countdown": "Finish Quiz · {0}",
          "providers.music_quiz.play_again": "Play again",
          "providers.music_quiz.set_up_new_game": "Set up new game…",
          "providers.music_quiz.enter_present_mode": "Present mode",
          "providers.music_quiz.strip_round_result": "{0} of {1} got it right",
        } as Record<string, string>
      )[key] ?? key;
    return message
      .replace("{0}", String(values[0] ?? ""))
      .replace("{1}", String(values[1] ?? ""));
  },
}));

afterEach(() => {
  vi.useRealTimers();
});

const HOST_STATE = {
  quiz_type: "guess_the_song",
  answer_type: "multiple_choice",
  phase: "lobby",
  name: "Quiz",
  include_similar_music: false,
  auto_start_at: null,
  round_count: 5,
  suggestion_count: 4,
  answer_duration: 30,
  mode: "venue",
  players: [],
  created_at: 1,
  sources: [],
  join_url: "http://join",
  rounds: [],
  current_round: null,
  playback: { mode: "venue", venue_player_id: null, venue_player_name: null },
} satisfies MusicQuizGuessTheSongHostState;
const HOST_ROUND = {
  question: "Which song is playing?",
  round_index: 0,
  started_at: 1,
  deadline: 31,
  auto_advance_at: null,
  suggestions: [],
} satisfies MusicQuizGuessTheSongRound;

describe("MusicQuizHostControlStrip", () => {
  it("uses the server deadline for replay and never starts on its own", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const wrapper = mountStrip("lobby", false, {
      autoStartAt: Date.now() / 1000 + 12,
    });
    const startButton = wrapper.get('[data-testid="start-quiz"]');

    expect(startButton.text()).toContain("Start now · 12s");

    await startButton.trigger("click");
    expect(wrapper.emitted("start")).toHaveLength(1);

    vi.advanceTimersByTime(12_000);
    await flushPromises();
    expect(startButton.text()).toContain("Start now · Waiting…");
    expect(wrapper.emitted("start")).toHaveLength(1);

    await wrapper.setProps({
      state: { ...HOST_STATE, phase: "lobby", auto_start_at: null },
    });
    expect(startButton.text()).toContain("Start Quiz");
    expect(startButton.text()).not.toContain("Start now");
    wrapper.unmount();
  });

  it.each(["lobby", "answering", "reveal", "finished"] as const)(
    "disables the %s action and the menu while busy",
    async (phase) => {
      const wrapper = mountStrip(phase, true);
      const buttons = wrapper.findAll("button");

      expect(buttons).toHaveLength(2);
      for (const button of buttons) {
        expect(button.attributes("disabled")).toBeDefined();
        await button.trigger("click");
      }
      expect(wrapper.emitted()).not.toHaveProperty("start");
      expect(wrapper.emitted()).not.toHaveProperty("reveal");
      expect(wrapper.emitted()).not.toHaveProperty("next");
      expect(wrapper.emitted()).not.toHaveProperty("reset");
    },
  );

  it.each([
    [false, "Next Round · 15s"],
    [true, "Finish Quiz · 15s"],
  ] as const)(
    "shows the authoritative reveal countdown for final=%s",
    async (isLastRound, expectedLabel) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
      const wrapper = mountStrip("reveal", false, {
        revealCountdown: true,
        autoAdvanceAt: Date.now() / 1000 + 15,
        isLastRound,
      });
      const nextButton = wrapper.get('[data-testid="next-quiz"]');

      expect(nextButton.text()).toContain(expectedLabel);
      await nextButton.trigger("click");
      expect(wrapper.emitted("next")).toEqual([[]]);
    },
  );

  it.each([
    [false, "Next Round"],
    [true, "Finish Quiz"],
  ] as const)(
    "keeps an elapsed reveal countdown actionable for final=%s",
    async (isLastRound, expectedLabel) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
      const wrapper = mountStrip("reveal", false, {
        revealCountdown: true,
        autoAdvanceAt: Date.now() / 1000 + 1,
        isLastRound,
      });
      const nextButton = wrapper.get('[data-testid="next-quiz"]');

      await vi.advanceTimersByTimeAsync(1_000);

      expect(nextButton.text()).toContain(expectedLabel);
      expect(nextButton.text()).not.toContain("0s");
      expect(nextButton.attributes("disabled")).toBeUndefined();
      expect(wrapper.emitted("next")).toBeUndefined();

      await nextButton.trigger("click");

      expect(wrapper.emitted("next")).toEqual([[]]);
    },
  );

  it("keeps a null reveal deadline manual", async () => {
    const wrapper = mountStrip("reveal", false, {
      revealCountdown: true,
      autoAdvanceAt: Date.now() / 1000 + 15,
    });
    const nextButton = wrapper.get('[data-testid="next-quiz"]');

    expect(nextButton.text()).toContain("·");

    await wrapper.setProps({
      currentRound: { ...HOST_ROUND, auto_advance_at: null },
    });

    expect(nextButton.text()).toContain("Next Round");
    expect(nextButton.text()).not.toContain("·");
    expect(nextButton.attributes("disabled")).toBeUndefined();

    await nextButton.trigger("click");
    expect(wrapper.emitted("next")).toEqual([[]]);
  });

  it("keeps replay separate from fresh setup", async () => {
    const wrapper = mountStrip("finished");
    const replayButton = wrapper.get('[data-testid="play-again"]');

    expect(replayButton.text()).toContain("Play again");

    await replayButton.trigger("click");
    expect(wrapper.emitted("reset")).toHaveLength(1);
    expect(wrapper.emitted("setUpNewGame")).toBeUndefined();

    const setupItem = await openMenuItem(wrapper, "Set up new game…");
    setupItem?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await flushPromises();
    expect(wrapper.emitted("setUpNewGame")).toHaveLength(1);
    expect(wrapper.emitted("reset")).toHaveLength(1);

    wrapper.unmount();
  });

  it.each([
    ["Present mode", "present"],
    ["End game", "endGame"],
  ] as const)("emits %s from the menu", async (label, event) => {
    const wrapper = mountStrip("answering");

    const item = await openMenuItem(wrapper, label);
    item?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await flushPromises();
    expect(wrapper.emitted(event)).toHaveLength(1);

    wrapper.unmount();
  });

  it("keeps the song hidden while players answer", () => {
    const wrapper = mountStrip("answering");

    expect(wrapper.text()).toContain("providers.music_quiz.strip_song_hidden");
  });

  it("shows the Trivia question while players answer", () => {
    const round = {
      ...HOST_ROUND,
      question: "Which band recorded this?",
    } satisfies MusicQuizTriviaRound;
    const state = {
      ...HOST_STATE,
      quiz_type: "trivia",
      language: "en",
      play_reveal_audio: true,
      phase: "answering",
      current_round: round,
    } satisfies MusicQuizTriviaHostState;
    const wrapper = mount(MusicQuizHostControlStrip, {
      props: { state, currentRound: round, busy: false, isLastRound: false },
    });

    expect(wrapper.text()).toContain("Which band recorded this?");
  });

  it.each([
    [[false, false], "providers.music_quiz.strip_round_result_none"],
    [[true, false], "1 of 2 got it right"],
    [[true, true], "providers.music_quiz.strip_round_result_all"],
  ])("sums up the round at the reveal", (answers, expected) => {
    const players = answers.map(
      (correct, index): MusicQuizMultipleChoicePlayer => ({
        name: `Player ${index}`,
        score: 0,
        ready: false,
        answered: true,
        active_from_round: 0,
        last_answer: { suggestion_id: "a", correct },
      }),
    );
    const wrapper = mountStrip("reveal", false, { players });

    expect(wrapper.text()).toContain(expected);
  });
});

async function openMenuItem(wrapper: VueWrapper, label: string) {
  await wrapper
    .get('[data-testid="host-control-more"]')
    .trigger("keydown", { key: "Enter" });
  await flushPromises();
  const item = Array.from(
    document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ).find((element) => element.textContent?.includes(label));
  expect(item).toBeDefined();
  return item;
}

function mountStrip(
  phase: MusicQuizPhase,
  busy = false,
  options: {
    autoStartAt?: number | null;
    revealCountdown?: boolean;
    autoAdvanceAt?: number | null;
    isLastRound?: boolean;
    players?: MusicQuizMultipleChoicePlayer[];
  } = {},
) {
  const currentRound =
    phase === "answering" || phase === "reveal"
      ? { ...HOST_ROUND, auto_advance_at: options.autoAdvanceAt ?? null }
      : null;
  return mount(MusicQuizHostControlStrip, {
    props: {
      state: {
        ...HOST_STATE,
        phase,
        auto_start_at: options.autoStartAt ?? null,
        current_round: currentRound,
        players: options.players ?? [],
      },
      currentRound,
      busy,
      isLastRound: options.isLastRound ?? false,
      revealCountdown: options.revealCountdown ?? false,
    },
  });
}
