import MediaSearch from "@/components/MediaSearch.vue";
import MusicQuizSourceSelector from "@/components/music-quiz/MusicQuizSourceSelector.vue";
import MusicQuizSteppedSetup from "@/components/music-quiz/MusicQuizSteppedSetup.vue";
import GuessTheSongSetup from "@/components/music-quiz/game-types/guess-the-song/GuessTheSongSetup.vue";
import TitleRevealSetup from "@/components/music-quiz/game-types/title-reveal/TitleRevealSetup.vue";
import type {
  MusicQuizCreateRequest,
  MusicQuizPlaybackOptions,
} from "@/composables/music-quiz/useMusicQuiz";
import api from "@/plugins/api";
import type { Player, Playlist } from "@/plugins/api/interfaces";
import { webPlayer } from "@/plugins/web_player";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playlist } from "../../fixtures/playlist";
import { pickSelectOption } from "../../fixtures/rekaSelect";

// The Plays on step looks up this device's player among the server's players.
vi.mock("@/plugins/api", () => {
  const api = { players: {} };
  return { api, default: api };
});

vi.mock("@/plugins/i18n", () => ({
  // a number is a plural count
  $t: (key: string, values: unknown[] | number = []) =>
    typeof values === "number"
      ? `${key}:${values}`
      : values.length
        ? `${key}:${values.join(",")}`
        : key,
  canonicalizeLocale: (locale: string) => locale,
  getLocaleDisplayName: (locale: string) => locale,
  getLocaleOptions: () => [],
  i18n: {
    global: {
      availableLocales: ["en"],
      locale: { value: "en" },
    },
  },
}));

// helpers/utils transitively imports router/auth, which need a real browser
vi.mock("@/helpers/utils", () => ({
  copyToClipboard: vi.fn(),
  getArtistsString: () => "",
  getAvatarImage: () => "",
  getImageThumbForItem: () => undefined,
  getMediaImageUrl: (url: string) => url,
}));

vi.mock("@/components/MediaItemThumb.vue", () => ({
  default: { name: "MediaItemThumb", template: "<div />" },
}));

// The search field is driven by emitting its "select", as a pick would.
vi.mock("@/components/MediaSearch.vue", async () => {
  const { defineComponent } = await import("vue");
  return {
    default: defineComponent({
      name: "MediaSearch",
      inheritAttrs: false,
      props: { inputId: { type: String, required: true } },
      emits: ["select"],
      template: '<input :id="inputId" data-testid="media-search-input" />',
    }),
  };
});

const PICKED = playlist({
  item_id: "picked",
  name: "Summer hits",
  uri: "library://playlist/picked",
});
const SEARCHED = playlist({
  item_id: "searched",
  name: "Road trip",
  uri: "library://playlist/searched",
});

const PLAYBACK_OPTIONS = {
  default_playback_mode: "venue",
  default_venue_player_id: null,
  venue_available: true,
  remote_available: true,
  venue_players: [
    { player_id: "living-room", name: "Living Room" },
    { player_id: "kitchen", name: "Kitchen" },
  ],
} satisfies MusicQuizPlaybackOptions;
const LAPTOP = { player_id: "laptop", name: "Marcel's Mac (Chrome)" };

const NEXT = '[data-testid="setup-next"]';
const CREATE = '[data-testid="setup-create"]';
// The Game step's cards.
const GAME_BUTTONS = "section.grid > button";

// the venue player listbox is portalled out of the wrapper, so tear it down
// even when an assertion fails
enableAutoUnmount(afterEach);

describe("MusicQuizSteppedSetup", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });
  afterEach(() => {
    webPlayer.player_id = null;
    delete api.players[LAPTOP.player_id];
    // "Play on this device" turns the web player on in localStorage
    localStorage.clear();
  });

  it("lists the available games and opens Music once one is picked", async () => {
    const wrapper = mountSetup();

    expect(progress(wrapper)).toBe("providers.music_quiz.setup_progress:1,5");
    expect(gameButtonLabels(wrapper)).toEqual([
      "providers.music_quiz.game_type_guess_the_song",
      "providers.music_quiz.game_type_music_timeline",
      "providers.music_quiz.game_type_title_reveal",
    ]);

    await wrapper.setProps({ availableQuizTypes: ["trivia"] });
    expect(gameButtonLabels(wrapper)).toEqual([
      "providers.music_quiz.game_type_guess_the_song",
      "providers.music_quiz.game_type_music_timeline",
      "providers.music_quiz.game_type_trivia",
      "providers.music_quiz.game_type_title_reveal",
    ]);

    await pickGame(wrapper, "providers.music_quiz.game_type_music_timeline");

    expect(progress(wrapper)).toBe("providers.music_quiz.setup_progress:2,5");
    expect(heading(wrapper)).toBe("providers.music_quiz.setup_step_music");
  });

  it("keeps Next disabled on Music until a source is picked", async () => {
    const wrapper = mountSetup();
    await pickGame(wrapper, "providers.music_quiz.game_type_guess_the_song");

    expect(wrapper.get(NEXT).attributes("disabled")).toBeDefined();

    wrapper.getComponent(MediaSearch).vm.$emit("select", SEARCHED);
    await nextTick();

    expect(wrapper.get(NEXT).attributes("disabled")).toBeUndefined();
  });

  it("goes back a step without losing the picks", async () => {
    const wrapper = mountSetup();
    await pickGame(wrapper, "providers.music_quiz.game_type_guess_the_song");
    await pickMusic(wrapper, PICKED);
    await next(wrapper);
    expect(progress(wrapper)).toBe("providers.music_quiz.setup_progress:3,5");

    await back(wrapper);

    expect(progress(wrapper)).toBe("providers.music_quiz.setup_progress:2,5");
    expect(removeButtonLabels(wrapper)).toEqual([
      `providers.music_quiz.remove_music_source:${PICKED.name}`,
    ]);
    expect(wrapper.get(NEXT).attributes("disabled")).toBeUndefined();

    await back(wrapper);

    expect(progress(wrapper)).toBe("providers.music_quiz.setup_progress:1,5");
    expect(
      wrapper
        .findAll(GAME_BUTTONS)
        .map((button) => button.attributes("aria-pressed")),
    ).toEqual(["true", "false", "false"]);
  });

  it("moves focus to the step's heading after Next and Back", async () => {
    const wrapper = mountSetup();
    await pickGame(wrapper, "providers.music_quiz.game_type_guess_the_song");
    await nextTick();

    const stepHeading = wrapper.get("h2");
    expect(stepHeading.attributes("tabindex")).toBe("-1");
    // focus on the heading also announces "Step 2 of 5"
    expect(
      document.getElementById(stepHeading.attributes("aria-describedby")!),
    ).toBe(wrapper.get('[data-testid="setup-progress"]').element);
    expect(document.activeElement).toBe(stepHeading.element);

    await back(wrapper);
    await nextTick();

    expect(heading(wrapper)).toBe("providers.music_quiz.choose_game_type");
    expect(document.activeElement).toBe(stepHeading.element);
  });

  it("shows the preparing state over the steps without losing the picks", async () => {
    const wrapper = mountSetup();
    await reachStep(wrapper, 2);
    const musicStep = () =>
      wrapper.get("#setup-include-similar-music").element.closest("section");

    // a stacking context keeps the z-10 overlay off the dialog's close button
    expect(
      wrapper.get('[data-testid="music-quiz-stepped-setup"]').classes(),
    ).toContain("isolate");

    await wrapper.setProps({ busy: true });
    await nextTick();

    const status = wrapper.get('[data-testid="music-quiz-preparing"]');
    expect(status.attributes("role")).toBe("status");
    expect(document.activeElement).toBe(status.element);
    expect(musicStep()?.classList.contains("hidden")).toBe(true);
    expect(musicStep()?.classList.contains("flex")).toBe(false);

    await wrapper.setProps({ busy: false });

    expect(progress(wrapper)).toBe("providers.music_quiz.setup_progress:2,5");
    expect(musicStep()?.classList.contains("flex")).toBe(true);
    expect(musicStep()?.classList.contains("hidden")).toBe(false);
    expect(removeButtonLabels(wrapper)).toEqual([
      `providers.music_quiz.remove_music_source:${PICKED.name}`,
    ]);
  });

  it("shows only the chosen game's rules on the Rules step", async () => {
    const wrapper = mountSetup();
    await pickGame(wrapper, "providers.music_quiz.game_type_guess_the_song");
    await pickMusic(wrapper, PICKED);
    await next(wrapper);

    expect(heading(wrapper)).toBe("providers.music_quiz.setup_step_rules");
    const rules = wrapper.getComponent(GuessTheSongSetup);
    expect(rules.props("stage")).toBe("rules");
    expect(rules.find("#quiz-rounds").exists()).toBe(true);
    // the music has its own step and Create comes at the end
    expect(rules.findComponent(MusicQuizSourceSelector).exists()).toBe(false);
    expect(wrapper.findAllComponents(MusicQuizSourceSelector)).toHaveLength(1);
    expect(
      rules.findAll("button").some((button) => button.text() === "create"),
    ).toBe(false);
  });

  it.each([
    ["guess_the_song", "#quiz-rounds"],
    ["music_timeline", "#music-timeline-seconds"],
    ["title_reveal", "#quiz-seconds"],
    ["trivia", "#trivia-choices"],
  ])("keeps Next off on %s's Rules while %s is empty", async (game, field) => {
    const wrapper = mountSetup({ availableQuizTypes: ["trivia"] });
    await pickGame(wrapper, `providers.music_quiz.game_type_${game}`);
    await pickMusic(wrapper, PICKED);
    await next(wrapper);
    expect(wrapper.get(NEXT).attributes("disabled")).toBeUndefined();

    await setNumber(wrapper, field, "");

    expect(wrapper.get(NEXT).attributes("disabled")).toBeDefined();

    await setNumber(wrapper, field, 20);

    expect(wrapper.get(NEXT).attributes("disabled")).toBeUndefined();
  });

  it("keeps each game's rules while switching game types", async () => {
    const wrapper = mountSetup({ playbackOptions: PLAYBACK_OPTIONS });
    await pickGame(wrapper, "providers.music_quiz.game_type_guess_the_song");
    await pickMusic(wrapper, PICKED);
    await wrapper.get("#setup-include-similar-music").trigger("click");
    await next(wrapper);
    await setNumber(wrapper, "#quiz-rounds", 8);

    await back(wrapper);
    await back(wrapper);
    await pickGame(wrapper, "providers.music_quiz.game_type_music_timeline");
    await next(wrapper);
    expect(rulesInput(wrapper, "#music-timeline-rounds")).toBe("5");
    await setNumber(wrapper, "#music-timeline-rounds", 12);

    await back(wrapper);
    await back(wrapper);
    await pickGame(wrapper, "providers.music_quiz.game_type_guess_the_song");
    await next(wrapper);

    expect(rulesInput(wrapper, "#quiz-rounds")).toBe("8");
    expect(
      wrapper.get("#setup-include-similar-music").attributes("aria-checked"),
    ).toBe("true");
    await next(wrapper);
    await pickSelectOption(wrapper, "#music-quiz-venue-player", "Kitchen");
    await next(wrapper);
    await wrapper.get(CREATE).trigger("click");
    expect(wrapper.emitted("create")?.[0]?.[0]).toMatchObject({
      quiz_type: "guess_the_song",
      config: { round_count: 8, include_similar_music: true },
    });

    await back(wrapper);
    await back(wrapper);
    await back(wrapper);
    await back(wrapper);
    await pickGame(wrapper, "providers.music_quiz.game_type_music_timeline");
    await next(wrapper);
    expect(rulesInput(wrapper, "#music-timeline-rounds")).toBe("12");
  });

  it("waits on Plays on until the playback choice is valid", async () => {
    const wrapper = mountSetup({ playbackOptionsLoading: true });
    await reachStep(wrapper, 4);

    expect(heading(wrapper)).toBe("providers.music_quiz.setup_step_plays_on");
    expect(
      wrapper.find('[data-testid="music-quiz-playback-loading"]').exists(),
    ).toBe(true);
    expect(wrapper.get(NEXT).attributes("disabled")).toBeDefined();

    // Venue is the default, but no speaker is picked yet
    await wrapper.setProps({
      playbackOptionsLoading: false,
      playbackOptions: PLAYBACK_OPTIONS,
    });
    expect(
      wrapper.get("#music-quiz-playback-venue").attributes("aria-checked"),
    ).toBe("true");
    expect(wrapper.get(NEXT).attributes("disabled")).toBeDefined();

    await pickSelectOption(wrapper, "#music-quiz-venue-player", "Kitchen");

    expect(wrapper.get(NEXT).attributes("disabled")).toBeUndefined();
  });

  it("offers a retry and keeps Next off when the playback options fail to load", async () => {
    const wrapper = mountSetup({ playbackOptionsError: true });
    await reachStep(wrapper, 4);

    const error = wrapper.get('[data-testid="music-quiz-playback-error"]');
    expect(error.text()).toContain(
      "providers.music_quiz.playback_options_unavailable",
    );
    expect(wrapper.get(NEXT).attributes("disabled")).toBeDefined();

    await error.get("button").trigger("click");
    expect(wrapper.emitted("retryPlaybackOptions")).toEqual([[]]);
  });

  it("keeps the known playback choice when refreshing the options fails", async () => {
    const wrapper = mountSetup({
      playbackOptions: {
        ...PLAYBACK_OPTIONS,
        default_venue_player_id: "kitchen",
      },
      playbackOptionsError: true,
    });
    await reachStep(wrapper, 4);
    await next(wrapper);
    await wrapper.get(CREATE).trigger("click");

    expect(wrapper.emitted("create")?.[0]?.[0]).toMatchObject({
      playback_mode: "venue",
      venue_player_id: "kitchen",
    });
  });

  it("starts from the server's defaults and leaves an unchanged choice alone", async () => {
    const options = {
      ...PLAYBACK_OPTIONS,
      default_playback_mode: "remote",
      default_venue_player_id: "kitchen",
    } satisfies MusicQuizPlaybackOptions;
    const wrapper = mountSetup({ playbackOptions: options });
    await reachStep(wrapper, 4);

    expect(
      wrapper.get("#music-quiz-playback-remote").attributes("aria-checked"),
    ).toBe("true");
    expect(wrapper.find("#music-quiz-venue-player").exists()).toBe(false);

    const updates = wrapper.emitted("update:playbackSelection")?.length ?? 0;
    await wrapper.setProps({
      playbackOptions: {
        ...options,
        venue_players: [...options.venue_players],
      },
    });
    expect(wrapper.emitted("update:playbackSelection")?.length ?? 0).toBe(
      updates,
    );

    await wrapper.get("#music-quiz-playback-venue").trigger("click");
    expect(wrapper.get("#music-quiz-venue-player").text()).toBe("Kitchen");
  });

  it.each([
    {
      name: "Remote stays usable without speakers",
      options: {
        ...PLAYBACK_OPTIONS,
        default_playback_mode: "remote",
        venue_players: [],
      },
      reason: "music-quiz-venue-unavailable",
      text: "providers.music_quiz.no_available_players",
      canContinue: true,
    },
    {
      name: "nothing can be played",
      options: {
        ...PLAYBACK_OPTIONS,
        venue_available: false,
        remote_available: false,
        venue_players: [],
      },
      reason: "music-quiz-no-playback-modes",
      text: "providers.music_quiz.no_playback_modes",
      canContinue: false,
    },
  ] satisfies {
    name: string;
    options: MusicQuizPlaybackOptions;
    reason: string;
    text: string;
    canContinue: boolean;
  }[])(
    "says why on Plays on when $name",
    async ({ options, reason, text, canContinue }) => {
      const wrapper = mountSetup({ playbackOptions: options });
      await reachStep(wrapper, 4);

      expect(wrapper.get(`[data-testid="${reason}"]`).text()).toBe(text);
      expect(wrapper.get(NEXT).attributes("disabled") === undefined).toBe(
        canContinue,
      );
    },
  );

  it("offers to play the game on this device on the Plays on step", async () => {
    const wrapper = mountSetup({ playbackOptions: PLAYBACK_OPTIONS });
    await reachStep(wrapper, 4);

    expect(
      wrapper.find('[data-testid="music-quiz-play-on-this-device"]').exists(),
    ).toBe(true);
  });

  it("waits for this device to connect before moving on", async () => {
    const wrapper = mountSetup({ playbackOptions: PLAYBACK_OPTIONS });
    await reachStep(wrapper, 4);
    await wrapper.get("#music-quiz-playback-remote").trigger("click");
    expect(wrapper.get(NEXT).attributes("disabled")).toBeUndefined();

    await wrapper
      .get('[data-testid="music-quiz-play-on-this-device"]')
      .trigger("click");

    expect(wrapper.get(NEXT).attributes("disabled")).toBeDefined();

    // this browser's player has registered and the server lists it
    webPlayer.player_id = LAPTOP.player_id;
    api.players[LAPTOP.player_id] = {
      player_id: LAPTOP.player_id,
      output_protocols: [],
    } as unknown as Player;
    await wrapper.setProps({
      playbackOptions: {
        ...PLAYBACK_OPTIONS,
        venue_players: [...PLAYBACK_OPTIONS.venue_players, LAPTOP],
      },
    });
    await nextTick();

    expect(wrapper.get(NEXT).attributes("disabled")).toBeUndefined();
    await next(wrapper);
    await wrapper.get(CREATE).trigger("click");
    expect(wrapper.emitted("create")?.[0]?.[0]).toMatchObject({
      playback_mode: "venue",
      venue_player_id: LAPTOP.player_id,
    });
  });

  it("calls this device's player This device in the summary", async () => {
    webPlayer.player_id = LAPTOP.player_id;
    api.players[LAPTOP.player_id] = {
      player_id: LAPTOP.player_id,
      output_protocols: [],
    } as unknown as Player;
    const wrapper = mountSetup({
      playbackOptions: {
        ...PLAYBACK_OPTIONS,
        venue_players: [...PLAYBACK_OPTIONS.venue_players, LAPTOP],
      },
    });
    await reachStep(wrapper, 4);
    await pickSelectOption(wrapper, "#music-quiz-venue-player", LAPTOP.name);
    await next(wrapper);

    expect(summaryRows(wrapper)[3]).toEqual([
      "providers.music_quiz.setup_step_plays_on",
      "providers.music_quiz.playback_summary_venue:this_device",
    ]);
  });

  it("summarises every pick and jumps back to the step a Change opens", async () => {
    const wrapper = mountSetup({ playbackOptions: PLAYBACK_OPTIONS });
    await reachStep(wrapper, 4);
    await pickSelectOption(wrapper, "#music-quiz-venue-player", "Kitchen");
    await next(wrapper);

    expect(heading(wrapper)).toBe("providers.music_quiz.setup_step_check");
    expect(summaryRows(wrapper)).toEqual([
      [
        "providers.music_quiz.setup_step_game",
        "providers.music_quiz.game_type_guess_the_song",
      ],
      ["providers.music_quiz.setup_step_music", PICKED.name],
      [
        "providers.music_quiz.setup_step_rules",
        expect.stringContaining("providers.music_quiz.setup_rules_rounds:5"),
      ],
      [
        "providers.music_quiz.setup_step_plays_on",
        "providers.music_quiz.playback_summary_venue:Kitchen",
      ],
    ]);
    expect(wrapper.find(NEXT).exists()).toBe(false);
    expect(wrapper.get(CREATE).attributes("disabled")).toBeUndefined();

    await wrapper
      .get(
        'button[aria-label="providers.music_quiz.setup_change_item:providers.music_quiz.setup_step_music"]',
      )
      .trigger("click");
    await nextTick();

    expect(progress(wrapper)).toBe("providers.music_quiz.setup_progress:2,5");
    expect(wrapper.find('[data-testid="setup-summary"]').exists()).toBe(false);
    expect(removeButtonLabels(wrapper)).toEqual([
      `providers.music_quiz.remove_music_source:${PICKED.name}`,
    ]);
  });

  it("creates the game from its rules, the picked music and the playback choice", async () => {
    const wrapper = mountSetup({ playbackOptions: PLAYBACK_OPTIONS });
    await pickGame(wrapper, "providers.music_quiz.game_type_guess_the_song");
    await pickMusic(wrapper, PICKED);
    wrapper.getComponent(MediaSearch).vm.$emit("select", SEARCHED);
    await wrapper.get("#setup-include-similar-music").trigger("click");
    await next(wrapper);
    await next(wrapper);
    await pickSelectOption(wrapper, "#music-quiz-venue-player", "Kitchen");
    await next(wrapper);

    expect(summaryRows(wrapper)[1]).toEqual([
      "providers.music_quiz.setup_step_music",
      `providers.music_quiz.setup_music_more:${PICKED.name},1 · providers.music_quiz.include_similar_music`,
    ]);

    await wrapper.get(CREATE).trigger("click");

    expect(wrapper.emitted("create")).toEqual([
      [
        {
          quiz_type: "guess_the_song",
          answer_type: "multiple_choice",
          playback_mode: "venue",
          venue_player_id: "kitchen",
          config: {
            round_count: 5,
            suggestion_count: 4,
            answer_duration: 30,
            difficulty: "normal",
            source_uris: [PICKED.uri, SEARCHED.uri],
            include_similar_music: true,
          },
        },
      ],
    ]);
  });
  it.each([
    {
      game: "guess_the_song",
      playsOn: "Kitchen",
      playback: { playback_mode: "venue", venue_player_id: "kitchen" },
      request: {
        quiz_type: "guess_the_song",
        answer_type: "multiple_choice",
        config: {
          round_count: 5,
          suggestion_count: 4,
          answer_duration: 30,
          difficulty: "normal",
          source_uris: [PICKED.uri],
          include_similar_music: false,
        },
      },
    },
    {
      game: "music_timeline",
      playsOn: "remote",
      playback: { playback_mode: "remote", venue_player_id: null },
      request: {
        quiz_type: "music_timeline",
        answer_type: "timeline",
        config: {
          round_count: 5,
          answer_duration: 30,
          source_uris: [PICKED.uri],
          include_similar_music: false,
          artist_bonus_mode: "off",
          title_bonus_mode: "off",
        },
      },
    },
    {
      game: "trivia",
      playsOn: LAPTOP.name,
      playback: { playback_mode: "venue", venue_player_id: LAPTOP.player_id },
      request: {
        quiz_type: "trivia",
        answer_type: "multiple_choice",
        config: {
          language: "en",
          play_reveal_audio: true,
          round_count: 5,
          suggestion_count: 4,
          answer_duration: 30,
          difficulty: "normal",
          source_uris: [PICKED.uri],
          include_similar_music: false,
        },
      },
    },
    {
      game: "title_reveal",
      playsOn: "Living Room",
      playback: { playback_mode: "venue", venue_player_id: "living-room" },
      request: {
        quiz_type: "title_reveal",
        answer_type: "hint_text",
        config: {
          round_count: 5,
          answer_duration: 45,
          hint_speed: "normal",
          typo_tolerance: "normal",
          artist_bonus_mode: "free_text",
          source_uris: [PICKED.uri],
          include_similar_music: false,
        },
      },
    },
  ] satisfies {
    game: string;
    playsOn: string;
    playback: Pick<MusicQuizCreateRequest, "playback_mode" | "venue_player_id">;
    request: MusicQuizCreateRequest;
  }[])(
    "creates $game playing on $playsOn with its full request",
    async ({ game, playsOn, playback, request }) => {
      webPlayer.player_id = LAPTOP.player_id;
      api.players[LAPTOP.player_id] = {
        player_id: LAPTOP.player_id,
        output_protocols: [],
      } as unknown as Player;
      const wrapper = mountSetup({
        availableQuizTypes: ["trivia"],
        playbackOptions: {
          ...PLAYBACK_OPTIONS,
          venue_players: [...PLAYBACK_OPTIONS.venue_players, LAPTOP],
        },
      });
      await pickGame(wrapper, `providers.music_quiz.game_type_${game}`);
      await pickMusic(wrapper, PICKED);
      await next(wrapper);
      await next(wrapper);
      if (playsOn === "remote") {
        await wrapper.get("#music-quiz-playback-remote").trigger("click");
      } else {
        await pickSelectOption(wrapper, "#music-quiz-venue-player", playsOn);
      }
      await next(wrapper);

      await wrapper.get(CREATE).trigger("click");

      expect(wrapper.emitted("create")).toEqual([
        [{ ...request, ...playback }],
      ]);
    },
  );

  it("creates a Remote game without a speaker", async () => {
    const wrapper = mountSetup({ playbackOptions: PLAYBACK_OPTIONS });
    await reachStep(wrapper, 4);
    await wrapper.get("#music-quiz-playback-remote").trigger("click");
    await next(wrapper);
    await wrapper.get(CREATE).trigger("click");

    expect(wrapper.emitted("create")?.[0]?.[0]).toMatchObject({
      playback_mode: "remote",
      venue_player_id: null,
    });
  });

  it("sets up Title Reveal with its own rules, summary and request", async () => {
    const wrapper = mountSetup({ playbackOptions: PLAYBACK_OPTIONS });
    await pickGame(wrapper, "providers.music_quiz.game_type_title_reveal");
    wrapper.getComponent(MediaSearch).vm.$emit("select", SEARCHED);
    await nextTick();
    await next(wrapper);

    const rules = wrapper.getComponent(TitleRevealSetup);
    expect(rules.props("stage")).toBe("rules");
    expect(rules.find("#quiz-hint-speed").exists()).toBe(true);
    expect(rules.findComponent(MusicQuizSourceSelector).exists()).toBe(false);
    expect(
      rules.findAll("button").some((button) => button.text() === "create"),
    ).toBe(false);

    await next(wrapper);
    await pickSelectOption(wrapper, "#music-quiz-venue-player", "Kitchen");
    await next(wrapper);

    expect(summaryRows(wrapper)[2]).toEqual([
      "providers.music_quiz.setup_step_rules",
      [
        "providers.music_quiz.setup_rules_rounds:5",
        "providers.music_quiz.setup_rules_seconds:45",
        "providers.music_quiz.setup_rules_bonus:providers.music_quiz.title_reveal_hint_speed,providers.music_quiz.title_reveal_hint_speed_normal",
        "providers.music_quiz.setup_rules_bonus:providers.music_quiz.title_reveal_typo_tolerance,providers.music_quiz.title_reveal_typo_tolerance_normal",
        "providers.music_quiz.title_reveal_artist_bonus_setting",
      ].join(" · "),
    ]);

    await wrapper.get(CREATE).trigger("click");

    expect(wrapper.emitted("create")).toEqual([
      [
        {
          quiz_type: "title_reveal",
          answer_type: "hint_text",
          playback_mode: "venue",
          venue_player_id: "kitchen",
          config: {
            round_count: 5,
            answer_duration: 45,
            hint_speed: "normal",
            typo_tolerance: "normal",
            artist_bonus_mode: "free_text",
            source_uris: [SEARCHED.uri],
            include_similar_music: false,
          },
        },
      ],
    ]);
  });
});

function mountSetup(
  props: {
    availableQuizTypes?: string[];
    playbackOptions?: MusicQuizPlaybackOptions | null;
    playbackOptionsLoading?: boolean;
    playbackOptionsError?: boolean;
  } = {},
) {
  return mount(MusicQuizSteppedSetup, {
    props: { busy: false, ...props },
    attachTo: document.body,
    // PlayerDeviceBadge uses the global $t
    global: { mocks: { $t: (key: string) => key } },
  });
}

type SetupWrapper = ReturnType<typeof mountSetup>;

function progress(wrapper: SetupWrapper) {
  return wrapper.get('[data-testid="setup-progress"]').text();
}

function heading(wrapper: SetupWrapper) {
  return wrapper.get("h2").text();
}

function gameButtonLabels(wrapper: SetupWrapper) {
  return wrapper
    .findAll(GAME_BUTTONS)
    .map((button) => button.get(".font-semibold").text());
}

function removeButtonLabels(wrapper: SetupWrapper) {
  return wrapper
    .findAll('button[aria-label^="providers.music_quiz.remove_music_source"]')
    .map((button) => button.attributes("aria-label"));
}

function summaryRows(wrapper: SetupWrapper) {
  return wrapper
    .get('[data-testid="setup-summary"]')
    .findAll("dl > div")
    .map((row) => [row.get("dt").text(), row.get("dd > span").text()]);
}

async function pickGame(wrapper: SetupWrapper, label: string) {
  const button = wrapper
    .findAll(GAME_BUTTONS)
    .find((candidate) => candidate.text().includes(label));
  if (!button) throw new Error(`no game button labelled ${label}`);
  await button.trigger("click");
}

async function pickMusic(wrapper: SetupWrapper, item: Playlist) {
  wrapper.getComponent(MediaSearch).vm.$emit("select", item);
  await nextTick();
}

async function next(wrapper: SetupWrapper) {
  await wrapper.get(NEXT).trigger("click");
  await nextTick();
}

async function back(wrapper: SetupWrapper) {
  await wrapper.get('button[aria-label="back"]').trigger("click");
  await nextTick();
}

/** Types a value into a number field and leaves it, which commits it. */
async function setNumber(
  wrapper: SetupWrapper,
  selector: string,
  value: number | "",
) {
  const input = wrapper.get(selector);
  await input.setValue(String(value));
  await input.trigger("blur");
}

function rulesInput(wrapper: SetupWrapper, selector: string) {
  return wrapper.get<HTMLInputElement>(selector).element.value;
}

/** Guess the Song with one playlist, up to `step`. */
async function reachStep(wrapper: SetupWrapper, step: number) {
  await pickGame(wrapper, "providers.music_quiz.game_type_guess_the_song");
  await pickMusic(wrapper, PICKED);
  for (let current = 2; current < step; current++) await next(wrapper);
}
