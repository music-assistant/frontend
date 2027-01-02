import LyricsViewer from "@/components/LyricsViewer.vue";
import type { MediaItemLyrics } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed, ref } from "vue";
import { track } from "../fixtures/track";

const clock = ref(0);
const { preferences } = vi.hoisted(() => ({
  preferences: {} as Record<string, unknown>,
}));

vi.mock("@/composables/lyrics/useLyricsElapsedTime", () => ({
  useLyricsElapsedTime: () => ({ elapsedTime: clock }),
}));

vi.mock("@/composables/userPreferences", () => ({
  useUserPreferences: () => ({
    getPreference: <T>(key: string, defaultValue: T) =>
      computed<T>(() =>
        key in preferences ? (preferences[key] as T) : defaultValue,
      ),
  }),
}));

beforeEach(() => {
  clock.value = 0;
  for (const key of Object.keys(preferences)) delete preferences[key];
});

const word = (text: string, start: number, end?: number) => ({
  text,
  start,
  end,
});

const document = (lines: MediaItemLyrics["lines"]): MediaItemLyrics[] => [
  { lines },
];

const mountViewer = (props: Record<string, unknown>) =>
  mount(LyricsViewer, {
    props,
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        ScrollArea: { template: "<div><slot /></div>" },
        Spinner: true,
      },
    },
  });

const activeLineText = (wrapper: ReturnType<typeof mountViewer>) => {
  const line = wrapper.find(".lyrics-line.active");
  const base = line.findAll(".lyric-word-base");
  return base.length ? base.map((word) => word.text()).join("") : line.text();
};

describe("LyricsViewer word lyrics", () => {
  it("keeps lines without word timings and adds intro and gap breaks", async () => {
    const wrapper = mountViewer({
      accurateTime: true,
      position: 15,
      wordLyrics: document([
        {
          text: "first line",
          start: 20,
          end: 21,
          words: [word("first ", 20, 20.5), word("line", 20.5, 21)],
        },
        { text: "plain line", start: 30 },
      ]),
    });
    await wrapper.vm.$nextTick();

    const lines = wrapper.findAll(".lyrics-line");
    expect(lines.length).toBe(4);
    expect(wrapper.findAll(".break-note").length).toBeGreaterThan(0);
    expect(lines[1].findAll(".lyric-word").map((word) => word.text())).toEqual([
      "first",
      "line",
    ]);
    expect(lines[3].text()).toBe("plain line");
    expect(lines[3].findAll(".lyric-word")).toHaveLength(0);
  });

  it("falls back to line rows for a word-only document without a precise clock", async () => {
    const wrapper = mountViewer({
      accurateTime: false,
      position: 0,
      wordLyrics: document([
        {
          text: "first",
          start: 1,
          words: [word("first", 1, 2)],
        },
        {
          text: "second",
          start: 3,
          words: [word("second", 3, 4)],
        },
      ]),
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll(".lyric-word")).toHaveLength(0);
    expect(wrapper.findAll(".lyrics-line").map((line) => line.text())).toEqual([
      "first",
      "second",
    ]);

    await wrapper.setProps({ position: 2 });
    expect(wrapper.find(".lyrics-line.active").text()).toBe("first");

    await wrapper.setProps({ position: 3 });
    expect(wrapper.find(".lyrics-line.active").text()).toBe("second");
  });

  it.each([false, true])(
    "keeps the active position when word timings arrive while paused (accurateTime=%s)",
    async (accurateTime) => {
      const wrapper = mountViewer({
        accurateTime,
        position: 0,
        lrcLyrics: "[00:01.00]hello\n[00:05.00]world",
      });
      await wrapper.vm.$nextTick();
      await wrapper.setProps({ position: 2 });
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();

      const active = () => wrapper.find(".lyrics-line.active");
      const content = () => wrapper.find(".synced-content");
      expect(activeLineText(wrapper)).toBe("hello");

      await wrapper.setProps({
        wordLyrics: document([
          {
            text: "hello",
            start: 1,
            words: [word("hello", 1, 2)],
          },
          {
            text: "world",
            start: 5,
            words: [word("world", 5, 6)],
          },
        ]),
      });
      await wrapper.vm.$nextTick();
      await wrapper.vm.$nextTick();

      expect(activeLineText(wrapper)).toBe("hello");
      expect(content().attributes("style")).toContain("translateY(0px)");
    },
  );

  it("starts a new track without an active line until the clock moves", async () => {
    clock.value = 190;
    const wrapper = mountViewer({
      mediaItem: track({ item_id: "1" }),
      lrcLyrics: "[00:01.00]old first\n[03:00.00]old last",
    });
    await wrapper.vm.$nextTick();
    const active = () => wrapper.find(".lyrics-line.active");
    expect(active().text()).toBe("old last");

    await wrapper.setProps({
      mediaItem: track({ item_id: "2" }),
      lrcLyrics: "[00:01.00]new first\n[03:00.00]new last",
    });
    expect(active().exists()).toBe(false);

    // word timings of the new track arrive before its playback runs
    await wrapper.setProps({
      wordLyrics: document([
        { text: "new first", start: 1, words: [word("new first", 1, 2)] },
        { text: "new last", start: 180, words: [word("new last", 180, 181)] },
      ]),
      accurateTime: true,
    });
    expect(active().exists()).toBe(false);

    clock.value = 1.5;
    await wrapper.vm.$nextTick();
    expect(activeLineText(wrapper)).toBe("new first");
  });

  it("renders the sweep highlight only on the active line", async () => {
    const wrapper = mountViewer({
      accurateTime: true,
      position: 0,
      wordLyrics: document([
        {
          text: "first",
          start: 1,
          words: [word("first", 1, 2)],
        },
        { text: "next", start: 5, words: [word("next", 5, 6)] },
      ]),
    });
    await wrapper.vm.$nextTick();
    await wrapper.setProps({ position: 3 });
    await wrapper.vm.$nextTick();

    const lines = wrapper.findAll(".lyrics-line");
    const firstHighlight = lines[0].find(".lyric-word-highlight");
    expect(firstHighlight.attributes("style")).toContain("color:");
    expect(lines[1].find(".lyric-word-highlight").exists()).toBe(false);
    expect(lines[0].find(".lyric-word-base").attributes("style")).toContain(
      "color:",
    );
  });

  it("fills the intro break for its full duration in word mode", async () => {
    const wrapper = mountViewer({
      accurateTime: true,
      position: 0,
      wordLyrics: document([
        {
          text: "first",
          start: 6,
          words: [word("first", 6, 7)],
        },
      ]),
    });
    await wrapper.vm.$nextTick();
    await wrapper.setProps({ position: 5.7 });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll(".break-note--filled")).toHaveLength(6);
    expect(wrapper.findAll(".break-note--filling")).toHaveLength(1);
  });

  it("does not invent a gap break when the last word has no end", async () => {
    const wrapper = mountViewer({
      accurateTime: true,
      position: 0,
      wordLyrics: document([
        {
          text: "hello",
          start: 1,
          words: [word("hello", 1)],
        },
        { text: "next", start: 10 },
      ]),
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll(".lyrics-line")).toHaveLength(2);
    expect(wrapper.findAll(".break-note")).toHaveLength(0);

    await wrapper.setProps({ position: 3 });
    expect(wrapper.find(".lyric-word-highlight").attributes("style")).toContain(
      "color:",
    );
  });

  it("prefers timed word line rows over untimed plain text", async () => {
    const wrapper = mountViewer({
      accurateTime: false,
      position: 0,
      lyrics: "plain first\nplain second",
      wordLyrics: document([
        { text: "timed first", start: 1 },
        { text: "timed second", start: 3 },
      ]),
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll(".lyric-word")).toHaveLength(0);
    expect(wrapper.findAll(".lyrics-line").map((line) => line.text())).toEqual([
      "timed first",
      "timed second",
    ]);

    await wrapper.setProps({ position: 2 });
    expect(wrapper.find(".lyrics-line.active").text()).toBe("timed first");
  });

  it("glides the highlight through word timings instead of switching at word starts", async () => {
    const wrapper = mountViewer({
      accurateTime: true,
      position: 0.9,
      wordLyrics: document([
        {
          text: "Hello world",
          start: 1,
          words: [word("Hello ", 1, 2), word("world", 3, 4)],
        },
        { text: "next", start: 5 },
      ]),
    });
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll(".lyric-word-highlight")).toHaveLength(0);

    await wrapper.setProps({ position: 1.4 });
    const duringFirstWord = wrapper.find(".lyric-word-highlight");
    expect(duringFirstWord.attributes("style")).toContain("linear-gradient");

    await wrapper.setProps({ position: 2 });
    const firstWord = wrapper.findAll(".lyric-word-highlight")[0];
    const secondWord = wrapper.findAll(".lyric-word-highlight")[1];
    expect(firstWord.attributes("style")).toContain("color:");
    expect(firstWord.attributes("style")).not.toContain("linear-gradient");
    expect(secondWord.attributes("style")).toBeUndefined();

    await wrapper.setProps({ position: 2.9 });
    expect(
      wrapper.findAll(".lyric-word-highlight")[1].attributes("style"),
    ).toBeUndefined();

    await wrapper.setProps({ position: 3 });
    expect(
      wrapper.findAll(".lyric-word-highlight")[1].attributes("style"),
    ).toBeUndefined();

    await wrapper.setProps({ position: 3.5 });
    expect(
      wrapper.findAll(".lyric-word-highlight")[1].attributes("style"),
    ).toContain("linear-gradient");

    await wrapper.setProps({ position: 5 });
    expect(activeLineText(wrapper)).toBe("next");
    expect(wrapper.findAll(".lyric-word-highlight")).toHaveLength(0);
  });

  it("reads right-to-left lines from the right and sweeps them that way", async () => {
    const wrapper = mountViewer({
      accurateTime: true,
      position: 1.5,
      wordLyrics: document([
        {
          text: "שלום עולם",
          start: 1,
          words: [word("שלום ", 1, 2), word("עולם", 2, 3)],
        },
      ]),
    });
    await wrapper.vm.$nextTick();

    const line = wrapper.find(".lyrics-line");
    expect(line.attributes("dir")).toBe("rtl");
    expect(line.classes()).toContain("lyrics-line--rtl");
    expect(wrapper.find(".lyric-word-highlight").attributes("style")).toContain(
      "270deg",
    );
  });

  it("grows and glows a word held by the singer", async () => {
    const wrapper = mountViewer({
      accurateTime: true,
      position: 0,
      wordLyrics: document([
        { text: "held", start: 1, words: [word("held", 1, 5)] },
      ]),
    });
    await wrapper.vm.$nextTick();
    await wrapper.setProps({ position: 3 });
    await wrapper.vm.$nextTick();

    const wordEl = wrapper.find(".lyric-word");
    expect(wordEl.findAll(".lyric-letter")).toHaveLength(8);
    expect(wordEl.find(".lyric-letter").attributes("style")).toContain(
      "scale(",
    );
    expect(wordEl.find(".lyric-word-highlight").attributes("style")).toContain(
      "text-shadow",
    );
  });

  it("lifts parenthetical backing vocals into a smaller lane", async () => {
    const wrapper = mountViewer({
      accurateTime: false,
      position: 1.5,
      lrcLyrics: "[00:01.00]need (and I)",
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.find(".lyric-lane").text()).toBe("(and I)");
  });

  it("reads the lyric size for the panel and fullscreen modes", async () => {
    preferences.lyrics_panel_scale = "large";
    preferences.lyrics_fullscreen_scale = "compact";
    const panel = mountViewer({
      mode: "panel",
      lyrics: "plain",
      anticipation: 1,
    });
    const fullscreen = mountViewer({
      mode: "fullscreen",
      lyrics: "plain",
      anticipation: 1,
    });
    await panel.vm.$nextTick();
    await fullscreen.vm.$nextTick();

    expect(panel.attributes("style")).toContain("--lyrics-scale: 1.4");
    expect(fullscreen.attributes("style")).toContain("--lyrics-scale: 1.05");
  });

  it("keeps only the chosen number of context lines visible", async () => {
    preferences.lyrics_context_lines = "2";
    const wrapper = mountViewer({
      accurateTime: true,
      position: 1.5,
      wordLyrics: document([
        { text: "one", start: 1, words: [word("one", 1, 2)] },
        { text: "two", start: 2, words: [word("two", 2, 3)] },
        { text: "three", start: 3, words: [word("three", 3, 4)] },
        { text: "four", start: 4, words: [word("four", 4, 5)] },
      ]),
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll(".lyrics-line--hidden")).toHaveLength(2);
  });

  it("fills line-synced lyrics with an estimated sweep when enabled", async () => {
    preferences.lyrics_estimated_sweep = true;
    const wrapper = mountViewer({
      accurateTime: false,
      position: 1.5,
      lrcLyrics: "[00:01.00]hello world\n[00:05.00]next line",
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll(".lyric-word").length).toBeGreaterThan(0);
    expect(wrapper.find(".lyric-word-highlight").attributes("style")).toContain(
      "linear-gradient",
    );
  });

  it("can turn the karaoke sweep and line blur off in preferences", async () => {
    preferences.lyrics_karaoke = false;
    preferences.lyrics_blur = false;
    const wrapper = mountViewer({
      accurateTime: true,
      position: 2,
      wordLyrics: document([
        {
          text: "first",
          start: 1,
          words: [word("first", 1, 2)],
        },
      ]),
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll(".lyric-word")).toHaveLength(0);
    expect(wrapper.find(".synced-container").classes()).not.toContain(
      "synced-container--blur",
    );
    expect(wrapper.find(".lyrics-line.active").text()).toBe("first");
  });
});
