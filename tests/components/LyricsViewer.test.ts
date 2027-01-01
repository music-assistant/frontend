import LyricsViewer from "@/components/LyricsViewer.vue";
import type { MediaItemLyrics } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { track } from "../fixtures/track";

const clock = ref(0);

vi.mock("@/composables/lyrics/useLyricsElapsedTime", () => ({
  useLyricsElapsedTime: () => ({ elapsedTime: clock }),
}));

beforeEach(() => {
  clock.value = 0;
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
      expect(active().text()).toBe("hello");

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

      expect(active().text()).toBe("hello");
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
    expect(active().text()).toBe("new first");
  });

  it("dims individual words only on the active line", async () => {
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
    const firstWord = lines[0].find(".lyric-word");
    const nextWord = lines[1].find(".lyric-word");
    expect(firstWord.classes()).toContain("opacity-45");
    expect(nextWord.classes()).not.toContain("opacity-45");
    expect(nextWord.classes()).not.toContain("opacity-100");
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
    expect(wrapper.find(".lyric-word.opacity-100").text()).toBe("hello");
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

  it("keeps word highlight boundaries through the line transition lead", async () => {
    const wrapper = mountViewer({
      accurateTime: true,
      position: 0.9,
      wordLyrics: document([
        {
          text: "Hello world",
          start: 1,
          words: [word("Hello ", 1, 2), word("world", 3)],
        },
        { text: "next", start: 5 },
      ]),
    });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll(".lyric-word.opacity-100")).toHaveLength(0);

    await wrapper.setProps({ position: 1 });
    expect(wrapper.find(".lyric-word.opacity-100").text()).toBe("Hello");

    await wrapper.setProps({ position: 2 });
    expect(wrapper.findAll(".lyric-word.opacity-100")).toHaveLength(0);

    await wrapper.setProps({ position: 3 });
    expect(wrapper.find(".lyric-word.opacity-100").text()).toBe("world");

    // inside the 0.5 s highlight lead the line and its last word stay active
    await wrapper.setProps({ position: 4.8 });
    expect(wrapper.find(".lyrics-line.active").text()).toContain("world");
    expect(wrapper.find(".lyric-word.opacity-100").text()).toBe("world");

    await wrapper.setProps({ position: 5 });
    expect(wrapper.find(".lyrics-line.active").text()).toBe("next");
    expect(wrapper.findAll(".lyric-word.opacity-100")).toHaveLength(0);
  });
});
