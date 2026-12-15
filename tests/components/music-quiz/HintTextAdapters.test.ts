import HintTextArtistBonus from "@/components/music-quiz/answer-types/hint-text/HintTextArtistBonus.vue";
import HintTextDashboardAnswer from "@/components/music-quiz/answer-types/hint-text/HintTextDashboardAnswer.vue";
import HintTextMask from "@/components/music-quiz/answer-types/hint-text/HintTextMask.vue";
import HintTextPlayerAnswer from "@/components/music-quiz/answer-types/hint-text/HintTextPlayerAnswer.vue";
import HintTextPresentAnswer from "@/components/music-quiz/answer-types/hint-text/HintTextPresentAnswer.vue";
import MusicQuizHostControlStrip from "@/components/music-quiz/MusicQuizHostControlStrip.vue";
import type {
  MusicQuizTitleRevealHostState,
  MusicQuizTitleRevealPersonalizedState,
  MusicQuizTitleRevealRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const ONE_PLAYER_ROW_HEIGHT = 200;
const BELOW_ONE_PLAYER_ROW_HEIGHT = 100;
const { playersAreaHeight } = vi.hoisted(() => ({
  playersAreaHeight: { value: 0 },
}));

// happy-dom has no layout, so the dashboard's players area gets a fixed size
vi.mock("@vueuse/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vueuse/core")>()),
  useElementSize: () => ({
    width: ref(0),
    height: ref(playersAreaHeight.value),
  }),
}));

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, args?: unknown[] | number) =>
    args === undefined ? key : `${key}:${[args].flat().join(",")}`,
}));

const currentRound = {
  question: null,
  round_index: 0,
  started_at: 1,
  deadline: Date.now() / 1000 + 30,
  auto_advance_at: null,
  mask: ["H", null, null, " ", null, null, null, "!"],
  revealed_count: 1,
  hint_count: 4,
  allowed_typos: 1,
  artist_bonus: false,
} satisfies MusicQuizTitleRevealRound;

function playerState(
  you: Partial<MusicQuizTitleRevealPersonalizedState["you"]> = {},
): MusicQuizTitleRevealPersonalizedState {
  return {
    quiz_type: "title_reveal",
    answer_type: "hint_text",
    hint_speed: "normal",
    typo_tolerance: "normal",
    artist_bonus_mode: "free_text",
    phase: "answering",
    name: "Quiz",
    include_similar_music: false,
    auto_start_at: null,
    round_count: 5,
    answer_duration: 30,
    mode: "remote",
    players: [
      {
        name: "Alice",
        score: 0,
        ready: false,
        answered: true,
        active_from_round: 0,
        solved_rank: 1,
      },
      {
        name: "Player",
        score: 0,
        ready: false,
        answered: false,
        active_from_round: 0,
        solved_rank: null,
      },
    ],
    current_round: currentRound,
    you: {
      name: "Player",
      score: 0,
      ready: false,
      active_from_round: 0,
      guesses: [],
      attempts_left: 30,
      solved: false,
      ...you,
    },
  };
}

describe("hint-text adapters", () => {
  it("renders hidden letters as blanks and keeps punctuation visible", () => {
    const wrapper = mount(HintTextMask, { props: { mask: currentRound.mask } });

    const cells = wrapper.findAll("span");
    expect(cells.map((cell) => cell.text())).toEqual([
      "H",
      "",
      "",
      "",
      "",
      "",
      "!",
    ]);
    expect(wrapper.attributes("aria-label")).toBe(
      "providers.music_quiz.title_reveal_mask_label:H__ ___!,5",
    );
    wrapper.unmount();
  });

  it("emits a trimmed guess and clears the input for the next one", async () => {
    const wrapper = mount(HintTextPlayerAnswer, {
      props: { state: playerState(), currentRound, busy: false },
      attachTo: document.body,
    });
    const input = wrapper.get<HTMLInputElement>(
      "[data-testid='hint-text-input']",
    );

    await input.setValue("  hey jude ");
    await wrapper.get("form").trigger("submit");

    expect(wrapper.emitted("submit")).toEqual([
      [{ answer_type: "hint_text", action: "guess_title", text: "hey jude" }],
    ]);
    expect(input.element.value).toBe("");
    expect(document.activeElement).toBe(input.element);
    wrapper.unmount();
  });

  it("clears an unsent guess when the next round starts", async () => {
    const wrapper = mount(HintTextPlayerAnswer, {
      props: { state: playerState(), currentRound, busy: false },
    });

    await wrapper.get("[data-testid='hint-text-input']").setValue("hey ju");
    await wrapper.setProps({
      currentRound: { ...currentRound, round_index: 1 },
    });

    expect(
      wrapper.get<HTMLInputElement>("[data-testid='hint-text-input']").element
        .value,
    ).toBe("");
    wrapper.unmount();
  });

  it("does not submit an empty guess or one without guesses left", async () => {
    const wrapper = mount(HintTextPlayerAnswer, {
      props: {
        state: playerState({ attempts_left: 0 }),
        currentRound,
        busy: false,
      },
    });

    await wrapper.get("[data-testid='hint-text-input']").setValue("hey jude");
    await wrapper.get("form").trigger("submit");

    expect(wrapper.emitted("submit")).toBeUndefined();
    expect(
      wrapper.get("[data-testid='hint-text-submit']").attributes("disabled"),
    ).toBeDefined();
    wrapper.unmount();
  });

  it("lists wrong guesses newest first and flags close ones", () => {
    const wrapper = mount(HintTextPlayerAnswer, {
      props: {
        state: playerState({
          guesses: [
            { text: "Hey Joe", correct: false, close: true },
            { text: "Help", correct: false, close: false },
          ],
        }),
        currentRound,
        busy: false,
      },
    });

    const items = wrapper.findAll("li").slice(0, 2);
    expect(items.map((item) => item.text())).toEqual([
      "Help",
      "Hey Joeproviders.music_quiz.title_reveal_close",
    ]);
    wrapper.unmount();
  });

  it("replaces the input with the solution once solved", () => {
    const wrapper = mount(HintTextPlayerAnswer, {
      props: {
        state: playerState({
          solved: true,
          solution: "Hey Jude!",
          points: 820,
        }),
        currentRound,
        busy: false,
      },
    });

    expect(wrapper.find("form").exists()).toBe(false);
    const solved = wrapper.get("[data-testid='hint-text-solved']");
    expect(solved.text()).toContain("Hey Jude!");
    expect(solved.text()).toContain(
      "providers.music_quiz.title_reveal_points:820",
    );
    wrapper.unmount();
  });

  it("tells a player who joined mid-round to wait for the next round", async () => {
    const wrapper = mount(HintTextPlayerAnswer, {
      props: {
        state: playerState({ active_from_round: 1 }),
        currentRound,
        busy: false,
      },
    });

    expect(wrapper.find("[data-testid='hint-text-input']").exists()).toBe(
      false,
    );
    expect(wrapper.text()).toContain("providers.music_quiz.waiting_for_next");

    await wrapper.setProps({
      state: { ...playerState({ active_from_round: 1 }), phase: "reveal" },
    });

    expect(wrapper.text()).not.toContain(
      "providers.music_quiz.title_reveal_not_solved",
    );
    expect(wrapper.text()).toContain("providers.music_quiz.waiting_for_next");
    wrapper.unmount();
  });

  it("renders nothing on reveal for a player who missed the title", () => {
    // The round result banner above the stage says how the round went.
    const wrapper = mount(HintTextPlayerAnswer, {
      props: {
        state: { ...playerState(), phase: "reveal" },
        currentRound,
        busy: false,
      },
    });

    expect(wrapper.text()).toBe("");
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("shows the mask and who already guessed on the dashboard", () => {
    const { you: _you, ...publicState } = playerState();
    const wrapper = mount(HintTextPresentAnswer, {
      props: { state: publicState, currentRound },
    });

    expect(wrapper.find("[data-testid='hint-text-mask']").exists()).toBe(true);
    expect(wrapper.text()).toContain("1 / 2");
    expect(wrapper.text()).not.toContain("Hey Jude");
    wrapper.unmount();
  });

  it("shows the mask, the hints and who guessed first on the TV dashboard", () => {
    playersAreaHeight.value = ONE_PLAYER_ROW_HEIGHT;
    const { you: _you, ...publicState } = playerState();
    const wrapper = mount(HintTextDashboardAnswer, {
      props: { state: publicState, currentRound },
    });

    expect(wrapper.find("[data-testid='hint-text-mask']").exists()).toBe(true);
    expect(wrapper.text()).toContain(
      "providers.music_quiz.title_reveal_hints_progress:1,4",
    );
    expect(wrapper.findAll("li").map((item) => item.text())).toEqual([
      "ALAlice #1providers.music_quiz.title_reveal_solved",
      "PLPlayerproviders.music_quiz.waiting_for_answer",
    ]);
    wrapper.unmount();
  });

  it("leaves the players out of the TV dashboard when not one row fits", () => {
    playersAreaHeight.value = BELOW_ONE_PLAYER_ROW_HEIGHT;
    const { you: _you, ...publicState } = playerState();
    const wrapper = mount(HintTextDashboardAnswer, {
      props: { state: publicState, currentRound },
    });

    expect(wrapper.find("[data-testid='hint-text-mask']").exists()).toBe(true);
    expect(wrapper.text()).not.toContain(
      "providers.music_quiz.title_reveal_solved_players",
    );
    wrapper.unmount();
  });

  it("shows the first-guess bonus once solved", () => {
    const wrapper = mount(HintTextPlayerAnswer, {
      props: {
        state: playerState({
          solved: true,
          solution: "Hey Jude",
          points: 1200,
          first_bonus: 200,
        }),
        currentRound,
        busy: false,
      },
    });

    expect(wrapper.get("[data-testid='hint-text-first-bonus']").text()).toBe(
      "providers.music_quiz.title_reveal_first_bonus:200",
    );
    expect(
      wrapper.find("[data-testid='hint-text-artist-bonus']").exists(),
    ).toBe(false);
    wrapper.unmount();
  });

  it("offers the artist bonus after the title and forwards guesses", async () => {
    const wrapper = mount(HintTextPlayerAnswer, {
      props: {
        state: playerState({
          solved: true,
          solution: "Hey Jude",
          points: 900,
          artist_bonus: { done: false },
        }),
        currentRound: { ...currentRound, artist_bonus: true },
        busy: false,
      },
    });

    await wrapper
      .get("[data-testid='hint-text-artist-input']")
      .setValue(" The Beatles ");
    await wrapper
      .get("[data-testid='hint-text-artist-bonus']")
      .trigger("submit");
    await wrapper.get("[data-testid='hint-text-artist-skip']").trigger("click");

    expect(wrapper.emitted("submit")).toEqual([
      [
        {
          answer_type: "hint_text",
          action: "guess_artist",
          text: "The Beatles",
        },
      ],
      [{ answer_type: "hint_text", action: "skip_artist" }],
    ]);
    wrapper.unmount();
  });

  it("shows the artist bonus result once answered", () => {
    const correct = mount(HintTextArtistBonus, {
      props: {
        bonus: {
          done: true,
          guess: "beatles",
          correct: true,
          points: 250,
          artist: "The Beatles",
        },
        busy: false,
      },
    });
    const skipped = mount(HintTextArtistBonus, {
      props: {
        bonus: {
          done: true,
          guess: null,
          correct: false,
          points: 0,
          artist: "The Beatles",
        },
        busy: false,
      },
    });

    expect(correct.get("[data-testid='hint-text-artist-result']").text()).toBe(
      "providers.music_quiz.title_reveal_artist_correct:The Beatles,250",
    );
    expect(skipped.get("[data-testid='hint-text-artist-result']").text()).toBe(
      "providers.music_quiz.title_reveal_artist_skipped:The Beatles",
    );
    correct.unmount();
    skipped.unmount();
  });

  it("keeps the title from the host's control strip until the reveal", async () => {
    const { you: _you, ...publicState } = playerState();
    const hostRound = {
      ...currentRound,
      answer_label: "SECRET TITLE",
      solution: "Secret Title",
      track_uri: "library://track/secret",
      image_url: "https://example.com/secret.jpg",
    } satisfies MusicQuizTitleRevealRound;
    const state = {
      ...publicState,
      current_round: hostRound,
      created_at: 1,
      sources: [],
      join_url: "https://example.com/join",
      rounds: [],
      playback: {
        mode: "remote",
        venue_player_id: null,
        venue_player_name: null,
      },
    } satisfies MusicQuizTitleRevealHostState;
    const wrapper = mount(MusicQuizHostControlStrip, {
      props: {
        state,
        currentRound: hostRound,
        busy: false,
        isLastRound: false,
      },
    });

    expect(wrapper.text()).toContain("providers.music_quiz.strip_song_hidden");
    expect(wrapper.html()).not.toMatch(/secret/i);

    const revealedRound = { ...hostRound, result: { correct: 1, total: 2 } };
    await wrapper.setProps({
      state: { ...state, phase: "reveal", current_round: revealedRound },
      currentRound: revealedRound,
    });

    expect(wrapper.text()).toContain(
      "providers.music_quiz.strip_round_result:1,2",
    );
    wrapper.unmount();
  });
});

describe("hint-text unsent guess", () => {
  const INPUT = "[data-testid='hint-text-input']";
  const SUBMIT = "[data-testid='hint-text-submit']";
  const HURRY = "[data-testid='hint-text-send-hurry']";
  const NOT_SENT = "[data-testid='hint-text-not-sent']";
  const ANSWER_SECONDS = 30;

  beforeEach(() => {
    // Only the countdown's clock is faked, so flushPromises keeps working.
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function mountRound() {
    const round = {
      ...currentRound,
      deadline: Date.now() / 1000 + ANSWER_SECONDS,
    };
    const wrapper = mount(HintTextPlayerAnswer, {
      props: { state: playerState(), currentRound: round, busy: false },
    });
    return { wrapper, round };
  }

  it("warns about typed text only in the last seconds", async () => {
    const { wrapper } = mountRound();
    await wrapper.get(INPUT).setValue("hey ju");
    vi.advanceTimersByTime((ANSWER_SECONDS - 6) * 1000);
    await flushPromises();
    expect(wrapper.get(HURRY).text()).toBe("");
    expect(wrapper.get(SUBMIT).attributes("class")).not.toContain("bg-warning");

    vi.advanceTimersByTime(1000);
    await flushPromises();
    expect(wrapper.get(HURRY).text()).toBe(
      "providers.music_quiz.title_reveal_send_hurry",
    );
    expect(wrapper.get(SUBMIT).attributes("class")).toContain("bg-warning");
    wrapper.unmount();
  });

  it("explains at reveal that typed text was not sent", async () => {
    const { wrapper, round } = mountRound();
    await wrapper.get(INPUT).setValue("hey ju");

    await wrapper.setProps({
      state: { ...playerState(), phase: "reveal", current_round: round },
    });

    expect(wrapper.get(NOT_SENT).text()).toBe(
      "providers.music_quiz.title_reveal_not_sent",
    );
    wrapper.unmount();
  });
});
