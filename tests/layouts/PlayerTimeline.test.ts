import PlayerTimeline from "@/layouts/default/PlayerOSD/PlayerTimeline.vue";
import apiDefault, { type MusicAssistantApi } from "@/plugins/api";
import { MediaType, PlaybackState, Scope } from "@/plugins/api/interfaces";
import { store as storeModule } from "@/plugins/store";
import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

const { hasScope, setPreference, track } = vi.hoisted(() => ({
  hasScope: vi.fn<(scope: Scope) => boolean>(),
  setPreference: vi.fn(),
  track: { width: 0 },
}));
vi.mock("@vueuse/core", async (importOriginal) => {
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  return {
    ...(await importOriginal<typeof import("@vueuse/core")>()),
    useElementSize: () => ({ width: ref(track.width), height: ref(0) }),
  };
});
vi.mock("@/composables/userPreferences", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/composables/userPreferences")>();
  return {
    ...actual,
    useUserPreferences: () => ({
      ...actual.useUserPreferences(),
      setPreference,
    }),
  };
});

// Only the fields the timeline and the elapsed-time resolver read are mocked;
// both are reactive so a state change is picked up the way the real store's is.
vi.mock("@/plugins/api", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  const api = reactive({
    queues: {},
    queueElapsedTime: {},
    playerCommandSeek: vi.fn<MusicAssistantApi["playerCommandSeek"]>(),
    playMedia: vi.fn<MusicAssistantApi["playMedia"]>(),
  });
  return { api, default: api };
});

vi.mock("@/plugins/store", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return {
    store: reactive({
      activePlayer: undefined,
      curQueueItem: undefined,
      currentUser: undefined,
    }),
  };
});

vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));

// The timeline only consults the sources to decide whether seeking is allowed,
// which is unrelated to the tick.
vi.mock("@/composables/activeSource", () => ({
  useActiveSource: () => ({ activeSource: { value: { can_seek: true } } }),
}));

vi.mock("@/composables/activeAudioSource", () => ({
  useActiveAudioSource: () => ({ activeAudioSource: { value: undefined } }),
}));

interface TestTiming {
  elapsed_time?: number;
  elapsed_time_last_updated?: number;
}

interface TestStore {
  activePlayer?: TestTiming & {
    player_id: string;
    active_source?: string;
    playback_state?: PlaybackState;
    current_media?: TestTiming & {
      duration?: number;
      media_type?: MediaType;
      queue_item_id?: string | null;
    };
  };
  curQueueItem?: {
    queue_item_id?: string;
    media_item?: {
      media_type?: MediaType;
      metadata?: {
        chapters?: {
          position: number;
          name: string;
          start: number;
          end: number | null;
        }[];
      };
    };
  };
  currentUser?: { preferences?: Record<string, unknown> };
}

const api = apiDefault as unknown as {
  queues: Record<
    string,
    {
      queue_id: string;
      state?: PlaybackState;
      active?: boolean;
      current_item?: { extra_attributes?: { playback_speed?: number } };
    }
  >;
  queueElapsedTime: Record<string, TestTiming>;
  playerCommandSeek: ReturnType<typeof vi.fn>;
  playMedia: ReturnType<typeof vi.fn>;
};
const store = storeModule as unknown as TestStore;

// epoch seconds the fake clock starts at; timestamps below are relative to this
const NOW = 1_700_000_000;

let wrapper: VueWrapper | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW * 1000);
  hasScope.mockReturnValue(true);
  track.width = 0;
  api.queues = {};
  api.queueElapsedTime = {};
  store.activePlayer = undefined;
  store.curQueueItem = undefined;
  store.currentUser = undefined;
});

afterEach(() => {
  // the store is shared, so an instance left mounted would react to the next
  // test's state and its timers would count towards that test's timer budget
  wrapper?.unmount();
  wrapper = undefined;
  // restore before the fake timers go, so the spies do not outlive them
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("PlayerTimeline", () => {
  it.each([
    ["playing", PlaybackState.PLAYING],
    ["paused", PlaybackState.PAUSED],
  ])("shows the position it mounts on for a %s player", (_state, state) => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: state,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: { duration: 300 },
    };

    mountTimeline();
    expect(elapsedLabel()).toBe("00:30");
  });

  it("animates a queue-sourced position", async () => {
    api.queues["q1"] = {
      queue_id: "q1",
      state: PlaybackState.PLAYING,
      active: true,
    };
    api.queueElapsedTime["q1"] = {
      elapsed_time: 10,
      elapsed_time_last_updated: NOW,
    };
    store.activePlayer = {
      player_id: "p1",
      active_source: "q1",
      playback_state: PlaybackState.PLAYING,
      current_media: { duration: 300 },
    };

    mountTimeline();
    expect(await elapsedLabelAfter(4)).toBe("00:14");
  });

  it("switches chapters from the local clock without a queue-time event", async () => {
    api.queues["q1"] = {
      queue_id: "q1",
      state: PlaybackState.PLAYING,
      active: true,
      current_item: {},
    };
    api.queueElapsedTime["q1"] = {
      elapsed_time: 59,
      elapsed_time_last_updated: NOW,
    };
    store.currentUser = {
      preferences: { audiobook_chapter_progress: true },
    };
    store.curQueueItem = {
      queue_item_id: "qi-1",
      media_item: {
        media_type: MediaType.AUDIOBOOK,
        metadata: {
          chapters: [
            { position: 1, name: "First", start: 0, end: 60 },
            { position: 2, name: "Second", start: 60, end: 120 },
          ],
        },
      },
    };
    store.activePlayer = {
      player_id: "p1",
      active_source: "q1",
      playback_state: PlaybackState.PLAYING,
      current_media: {
        duration: 120,
        media_type: MediaType.AUDIOBOOK,
        queue_item_id: "qi-1",
      },
    };

    mountTimeline();
    expect(elapsedLabel()).toBe("00:59");

    expect(await elapsedLabelAfter(2)).toBe("00:01");
  });

  it("seeks from a chapter-relative position to the absolute media position", async () => {
    playTwoChapterBook(true, 75);

    mountTimeline({
      SliderRoot: {
        template:
          "<div><button class=\"test-slider\" @click=\"$emit('update:modelValue', [10]); $emit('value-commit')\"></button><slot /></div>",
      },
    });
    await wrapper!.get(".test-slider").trigger("click");
    expect(api.playerCommandSeek).toHaveBeenCalledWith("p1", 70);
  });

  it("splits the track into chapters and names the hovered one", async () => {
    playTwoChapterBook(false, 0);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 120, 8),
    );

    mountTimeline({
      SliderRoot: { template: '<div class="slider-root"><slot /></div>' },
      SliderTrack: { template: "<div><slot /></div>" },
    });
    expect(wrapper!.findAll('[data-testid="chapter-segment"]')).toHaveLength(2);
    expect(wrapper!.get('[data-testid="timeline-chapter-name"]').text()).toBe(
      "Chapter 1 of 2",
    );

    await wrapper!.find(".slider-root").trigger("pointermove", { clientX: 90 });

    await nextTick();
    expect(
      document.body.querySelector('[data-testid="timeline-hover-label"]')
        ?.textContent,
    ).toContain("01:30 · Second");
  });

  it("shows the time under the pointer on a track without chapters", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: { duration: 300 },
    };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 120, 8),
    );

    mountTimeline({
      SliderRoot: { template: '<div class="slider-root"><slot /></div>' },
      SliderTrack: { template: "<div><slot /></div>" },
    });
    await wrapper!.find(".slider-root").trigger("pointermove", { clientX: 30 });

    await nextTick();
    const label = document.body.querySelector(
      '[data-testid="timeline-hover-label"]',
    )?.textContent;
    expect(label).toContain("01:15");
    expect(label).not.toContain("·");
  });

  it.each([false, true])(
    "counts the playing chapter and switches chapter progress from it, chapter progress %s",
    async (chapterProgress) => {
      playTwoChapterBook(chapterProgress, 75);
      setPreference.mockClear();

      mountTimeline();
      const name = wrapper!.get('[data-testid="timeline-chapter-name"]');
      expect(name.text()).toBe("Chapter 2 of 2");
      await name.trigger("click");
      expect(setPreference).toHaveBeenCalledWith(
        "audiobook_chapter_progress",
        !chapterProgress,
      );
    },
  );

  // with chapter progress the track spans the playing chapter only
  it.each([
    [
      false,
      [
        ["In the first", "00:30 · First", "25%"],
        ["In the second", "01:30 · Second", "75%"],
      ],
    ],
    [true, [["In the second", "00:30 · Second", "50%"]]],
  ])(
    "marks the bookmarks on the track, chapter progress %s",
    async (chapterProgress, expected) => {
      playTwoChapterBook(chapterProgress, 75);
      api.playerCommandSeek.mockClear();

      mountTimeline({
        SliderRoot: { template: "<div><slot /></div>" },
        SliderTrack: { template: "<div><slot /></div>" },
      });
      const bookmark = {
        provider_instance: "audiobookshelf--1",
        item_id: "book1",
        stored_by_music_assistant: false,
      };
      await wrapper!.setProps({
        bookmarks: [
          { ...bookmark, name: "In the first", start: 30 },
          { ...bookmark, name: "In the second", start: 90 },
        ],
      });
      const markers = wrapper!.findAll('[data-testid="bookmark-tick"]');

      // named with its position and chapter, as its tooltip shows it
      expect(
        markers.map((x) => [
          ...x.attributes("aria-label")!.split(", "),
          (x.element as HTMLElement).style.left,
        ]),
      ).toEqual(expected);
      await markers[markers.length - 1].trigger("click");
      expect(api.playerCommandSeek).toHaveBeenCalledWith("p1", 90);
    },
  );

  it("shows the position but offers no seeking to a user who may not control the player", async () => {
    hasScope.mockImplementation((scope) => scope !== Scope.PLAYERS_CONTROL);
    playTwoChapterBook(false, 75);
    api.playerCommandSeek.mockClear();

    mountTimeline({
      SliderRoot: {
        props: ["disabled"],
        template:
          '<div class="slider-root" :data-disabled="disabled"><slot /></div>',
      },
      SliderTrack: { template: "<div><slot /></div>" },
    });
    await wrapper!.setProps({
      bookmarks: [
        {
          provider_instance: "audiobookshelf--1",
          item_id: "book1",
          stored_by_music_assistant: false,
          name: "In the first",
          start: 30,
        },
      ],
    });
    await wrapper!.get('[data-testid="bookmark-tick"]').trigger("click");

    expect(elapsedLabel()).toBe("01:15");
    expect(wrapper!.get(".slider-root").attributes("data-disabled")).toBe(
      "true",
    );
    expect(api.playerCommandSeek).not.toHaveBeenCalled();
  });

  it("keeps the final chapter-relative position at exact media completion", async () => {
    playTwoChapterBook(true, 120);

    mountTimeline();
    expect(elapsedLabel()).toBe("01:00");
    expect(wrapper!.find(".time-text-right").text()).toBe("01:00");
  });

  it("animates a current_media position for an external source", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      current_media: {
        duration: 300,
        elapsed_time: 20,
        elapsed_time_last_updated: NOW,
      },
    };

    mountTimeline();
    expect(await elapsedLabelAfter(5)).toBe("00:25");
  });

  it("animates a player-level position when current_media reports none", async () => {
    // players that only report their position at player level, e.g. a Home
    // Assistant media_player with a media_position but no media_title
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: { duration: 300 },
    };

    mountTimeline();
    expect(await elapsedLabelAfter(6)).toBe("00:36");
  });

  it("animates a player-level position with no current_media at all", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
    };

    mountTimeline();
    expect(await elapsedLabelAfter(6)).toBe("00:36");
  });

  it.each([
    ["there is no current_media", undefined],
    ["current_media reports no duration", {}],
  ])("keeps the label running when %s", async (_case, currentMedia) => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: currentMedia,
    };

    mountTimeline();
    expect(await elapsedLabelAfter(6)).toBe("00:36");
  });

  it.each([
    ["for every pixel the bar moves", { duration: 300 }, 20],
    ["every second when a pixel takes longer", { duration: 36000 }, 10],
    ["every second without a duration", {}, 10],
    ["every second on a hidden page", { duration: 300, hidden: true }, 10],
    ["every second the media plays", { duration: 36000, speed: 1.5 }, 15],
  ])(
    "updates %s",
    async (
      _case,
      {
        duration,
        hidden = false,
        speed = 1,
      }: { duration?: number; hidden?: boolean; speed?: number },
      updates,
    ) => {
      track.width = 600;
      vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
      api.queues["q1"] = {
        queue_id: "q1",
        state: PlaybackState.PLAYING,
        active: true,
        current_item: { extra_attributes: { playback_speed: speed } },
      };
      api.queueElapsedTime["q1"] = {
        elapsed_time: 30,
        elapsed_time_last_updated: NOW,
      };
      store.activePlayer = {
        player_id: "p1",
        active_source: "q1",
        playback_state: PlaybackState.PLAYING,
        current_media: { duration },
      };
      const positions: number[] = [];
      mountTimeline({
        SliderRoot: {
          props: ["modelValue"],
          watch: {
            modelValue: ([position]: number[]) => positions.push(position),
          },
          template: "<div><slot /></div>",
        },
      });
      // the first tick only aligns the next ones to the position
      await vi.advanceTimersByTimeAsync(100);
      positions.length = 0;

      await vi.advanceTimersByTimeAsync(10_000);
      expect(positions).toHaveLength(updates);
    },
  );

  it("does not start the tick for a source that is paused", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PAUSED,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: { duration: 300 },
    };

    mountTimeline();
    expect(await elapsedLabelAfter(10)).toBe("00:30");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops ticking once playback stops", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: { duration: 300 },
    };

    mountTimeline();
    expect(await elapsedLabelAfter(4)).toBe("00:34");

    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PAUSED,
      elapsed_time: 34,
      elapsed_time_last_updated: NOW + 4,
      current_media: { duration: 300 },
    };
    await nextTick();
    // the timer is released rather than left running behind a frozen label
    expect(vi.getTimerCount()).toBe(0);
    expect(await elapsedLabelAfter(20)).toBe("00:34");
  });

  it("shows Live and stops ticking once a radio stream stops", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      current_media: {
        media_type: MediaType.RADIO,
        duration: 300,
        elapsed_time: 30,
        elapsed_time_last_updated: NOW,
      },
    };

    mountTimeline();
    expect(await elapsedLabelAfter(4)).toBe("00:34");

    store.activePlayer = {
      ...store.activePlayer,
      playback_state: PlaybackState.IDLE,
    };
    await nextTick();
    expect(vi.getTimerCount()).toBe(0);
    expect(elapsedLabel()).toBe("Live");
  });

  it.each([
    [
      "with its position",
      { elapsed_time: 100, elapsed_time_last_updated: NOW },
      "07:10",
    ],
    ["without its position", {}, ""],
  ])("shows a radio song's length only %s", (_case, songTiming, total) => {
    api.queues["q1"] = {
      queue_id: "q1",
      state: PlaybackState.PLAYING,
      active: true,
    };
    // the queue counts from when the station was tuned in
    api.queueElapsedTime["q1"] = {
      elapsed_time: 1289,
      elapsed_time_last_updated: NOW,
    };
    store.activePlayer = {
      player_id: "p1",
      active_source: "q1",
      playback_state: PlaybackState.PLAYING,
      current_media: {
        media_type: MediaType.RADIO,
        duration: 430,
        ...songTiming,
      },
    };

    mountTimeline();
    expect(wrapper!.find(".time-text-right").text()).toBe(total);
  });

  it("stops a radio song's position at its end until the next song arrives", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      current_media: {
        media_type: MediaType.RADIO,
        duration: 301,
        elapsed_time: 290,
        elapsed_time_last_updated: NOW,
      },
    };

    mountTimeline();
    expect(await elapsedLabelAfter(20)).toBe("05:01");

    await wrapper!.find(".time-text-left").trigger("click");
    expect(elapsedLabel()).toBe("-00:00");
  });

  it("shows no position when no source reports one", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      current_media: { duration: 300 },
    };

    mountTimeline();
    expect(await elapsedLabelAfter(10)).toBe("00:00");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("releases the tick on unmount", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PLAYING,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: { duration: 300 },
    };

    mountTimeline();
    await elapsedLabelAfter(1);
    expect(vi.getTimerCount()).toBe(1);

    wrapper!.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the waveform's height for a flat track when asked to", () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PAUSED,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: { duration: 300 },
    };
    // the height classes of the timeline box and of its slider
    const heights = (props: Record<string, unknown>) => {
      wrapper?.unmount();
      wrapper = mount(PlayerTimeline, {
        props,
        global: { stubs: { WaveformTrack: true } },
      });
      const heightClasses = (classes: string[]) =>
        classes.filter((c) => /(^|:)h-/.test(c));
      return [
        heightClasses(wrapper.classes()),
        heightClasses(wrapper.get('[data-slot="slider"]').classes()),
      ];
    };

    const waveform = heights({ waveform: [0.5, 0.5] });

    expect(heights({ reserveWaveformHeight: true })).toEqual(waveform);
    expect(heights({})).not.toEqual(waveform);
  });

  it("seeks to the pointer position when the pointer moves during a waveform click", async () => {
    store.activePlayer = {
      player_id: "p1",
      playback_state: PlaybackState.PAUSED,
      elapsed_time: 30,
      elapsed_time_last_updated: NOW,
      current_media: { duration: 300 },
    };
    api.playerCommandSeek.mockClear();

    wrapper = mount(PlayerTimeline, {
      props: { waveform: [0.5, 0.5] },
      global: { stubs: { WaveformTrack: true } },
    });
    const slider = wrapper.get('[data-slot="slider"]').element as HTMLElement;
    vi.spyOn(slider, "getBoundingClientRect").mockReturnValue(
      new DOMRect(100, 0, 200, 40),
    );
    const captured = new Set<number>();
    Object.assign(slider, {
      setPointerCapture: (id: number) => captured.add(id),
      hasPointerCapture: (id: number) => captured.has(id),
      releasePointerCapture: (id: number) => captured.delete(id),
    });

    // a click that drifts a few px between press and release
    const pointer = (type: string, clientX: number) =>
      slider.dispatchEvent(
        new PointerEvent(type, { clientX, pointerId: 1, bubbles: true }),
      );
    pointer("pointerdown", 200);
    await nextTick();
    pointer("pointermove", 202);
    await nextTick();
    pointer("pointerup", 202);
    await nextTick();

    expect(api.playerCommandSeek).toHaveBeenCalledWith("p1", 153);
  });
});

// a paused two-chapter audiobook of 120 seconds at the given position
function playTwoChapterBook(chapterProgress: boolean, elapsed: number) {
  api.queues["q1"] = {
    queue_id: "q1",
    state: PlaybackState.PAUSED,
    active: true,
    current_item: {},
  };
  api.queueElapsedTime["q1"] = {
    elapsed_time: elapsed,
    elapsed_time_last_updated: NOW,
  };
  store.currentUser = {
    preferences: { audiobook_chapter_progress: chapterProgress },
  };
  store.curQueueItem = {
    queue_item_id: "qi-1",
    media_item: {
      media_type: MediaType.AUDIOBOOK,
      metadata: {
        chapters: [
          { position: 1, name: "First", start: 0, end: 60 },
          { position: 2, name: "Second", start: 60, end: 120 },
        ],
      },
    },
  };
  store.activePlayer = {
    player_id: "p1",
    active_source: "q1",
    playback_state: PlaybackState.PAUSED,
    current_media: {
      duration: 120,
      media_type: MediaType.AUDIOBOOK,
      queue_item_id: "qi-1",
    },
  };
}

function mountTimeline(extraStubs: Record<string, unknown> = {}) {
  wrapper = mount(PlayerTimeline, {
    props: { showLabels: true },
    global: {
      // mounting reka's slider for real costs orders of magnitude more than the
      // rest of the component; the time labels render outside of it anyway.
      stubs: {
        SliderRoot: true,
        SliderTrack: true,
        SliderRange: true,
        SliderThumb: true,
        ...extraStubs,
      },
    },
  });
}

function elapsedLabel(): string {
  return wrapper!.find(".time-text-left").text();
}

/**
 * The elapsed-time label after `seconds` of wall-clock time have passed with no
 * store update in between, so only the component's own tick can move it. The
 * tick lands within a few milliseconds after each whole second.
 */
async function elapsedLabelAfter(seconds: number): Promise<string> {
  await vi.advanceTimersByTimeAsync(seconds * 1000 + 5);
  await nextTick();
  return elapsedLabel();
}
