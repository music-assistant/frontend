import { mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import LyricsViewer from "@/components/LyricsViewer.vue";
import { track } from "../fixtures/track";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const props = {
  interactive: true,
  canSeek: true,
  position: 1,
  lrcLyrics: "[00:00]First\n[00:05]Second\n[00:10.25]Third",
};

afterEach(() => {
  vi.useRealTimers();
});

it("keeps one lyric in the tab order and skips musical breaks with arrow keys", async () => {
  const wrapper = mount(LyricsViewer, {
    attachTo: document.body,
    props: {
      ...props,
      position: 6,
      lrcLyrics: "[00:00]First\n[00:04]\n[00:12]Second",
    },
  });
  try {
    const [first, second] = wrapper.findAll<HTMLButtonElement>(
      ".lyrics-line button",
    );
    const tabStops = () =>
      wrapper
        .findAll<HTMLButtonElement>(".lyrics-line button")
        .filter((line) => line.element.tabIndex === 0)
        .map((line) => line.text());
    expect(tabStops()).toEqual(["Second"]);
    second.element.focus();
    await second.trigger("keydown", { key: "ArrowUp" });
    expect(document.activeElement).toBe(first.element);
    expect(tabStops()).toEqual(["First"]);
    await first.trigger("keydown", { key: "ArrowDown" });
    expect(document.activeElement).toBe(second.element);
    expect(wrapper.emitted("seek")).toBeUndefined();
  } finally {
    wrapper.unmount();
  }
});

it("forgets the focused lyric when the track changes", async () => {
  const wrapper = mount(LyricsViewer, {
    attachTo: document.body,
    props: { ...props, mediaItem: track({ item_id: "first" }) },
  });
  try {
    const third = wrapper.findAll<HTMLButtonElement>(".lyrics-line button")[2];
    third.element.focus();
    await nextTick();
    expect(third.element.tabIndex).toBe(0);
    // Like Firefox and Safari, happy-dom sends no blur when the line is removed.
    await wrapper.setProps({
      mediaItem: track({ item_id: "second" }),
      lrcLyrics: "[00:00]Next first\n[00:05]Next second",
    });
    const tabStops = wrapper
      .findAll<HTMLButtonElement>(".lyrics-line button")
      .filter((line) => line.element.tabIndex === 0)
      .map((line) => line.text());
    expect(tabStops).toEqual(["Next first"]);
  } finally {
    wrapper.unmount();
  }
});

it("seeks to the line's playback time including the sync correction", async () => {
  const wrapper = mount(LyricsViewer, { props: { ...props, offset: -2 } });
  await wrapper.findAll("button")[2].trigger("click");
  expect(wrapper.emitted("seek")).toEqual([[12]]);
  wrapper.unmount();
});

it.each(["11.40", "10.60"])(
  "resumes following the selected line when the next timestamp is %s",
  async (nextTime) => {
    const wrapper = mount(LyricsViewer, {
      props: {
        ...props,
        lrcLyrics: `[00:00]Intro\n[00:10.60]First\n[00:${nextTime}]Second\n[00:14]Last`,
      },
    });
    await wrapper.get(".lyrics-fade").trigger("wheel");
    await wrapper.findAll(".lyrics-line button")[1].trigger("click");
    const [[position]] = wrapper.emitted<[number]>("seek")!;
    await wrapper.setProps({ position });
    expect(wrapper.get(".active").text()).toBe("First");
    expect(wrapper.find("[data-slot=button]").exists()).toBe(false);
    await wrapper.setProps({ position: 12 });
    expect(wrapper.get(".active").text()).toBe(
      nextTime === "11.40" ? "Second" : "First",
    );
    await wrapper.setProps({ position: 14 });
    expect(wrapper.get(".active").text()).toBe("Last");
    wrapper.unmount();
  },
);

it("keeps the clicked line in view until the player confirms the seek", async () => {
  const wrapper = mount(LyricsViewer, { props: { ...props, position: 6 } });
  const lines = wrapper.findAll(".lyrics-line");
  const viewport = wrapper.get(".synced-content").element.parentElement!;
  const scroll = vi.spyOn(viewport, "scrollTo");
  for (const [index, line] of lines.entries()) {
    vi.spyOn(line.element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, index * 60, 100, 40),
    );
  }
  await lines[0].get("button").trigger("click");
  await wrapper.setProps({ position: 11 });
  expect(scroll).not.toHaveBeenCalled();
  expect(lines[0].classes()).not.toContain("opacity-0");
  await wrapper.setProps({ position: 0 });
  expect(scroll).toHaveBeenCalledWith({ top: 20, behavior: "smooth" });
  wrapper.unmount();
});

it("waits for a backward seek even when the highlighted line stays the same", async () => {
  const wrapper = mount(LyricsViewer, {
    props: {
      ...props,
      position: 13,
      lrcLyrics: "[00:00]Intro\n[00:04.60]First\n[00:05.60]Second\n[00:18]Last",
    },
  });
  await wrapper.get(".lyrics-fade").trigger("wheel");
  await wrapper.findAll(".lyrics-line button")[1].trigger("click");
  expect(wrapper.emitted("seek")).toEqual([[5]]);
  await wrapper.setProps({ position: 13.1 });
  expect(wrapper.find("[data-slot=button]").exists()).toBe(true);
  await wrapper.setProps({ position: 5.1 });
  expect(wrapper.find("[data-slot=button]").exists()).toBe(false);
  wrapper.unmount();
});

it("keeps following when the player reports back a little after the seek", async () => {
  vi.useFakeTimers();
  const wrapper = mount(LyricsViewer, {
    props: { ...props, lrcLyrics: "[00:00]A\n[00:04.60]B\n[00:05.60]C" },
  });
  const viewport = wrapper.get(".synced-content").element.parentElement!;
  const scroll = vi.spyOn(viewport, "scrollTo");
  const [, clicked, next] = wrapper.findAll(".lyrics-line");
  vi.spyOn(next.element, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 150, 100, 40),
  );
  await clicked.get("button").trigger("click");
  expect(wrapper.emitted("seek")).toEqual([[5]]);
  await wrapper.setProps({ position: 5.2 });
  expect(next.classes()).toContain("active");
  expect(scroll).toHaveBeenCalledWith({ top: 170, behavior: "smooth" });
  wrapper.unmount();
});

it("resumes following while another finger rests outside the lyrics", async () => {
  vi.useFakeTimers();
  const wrapper = mount(LyricsViewer, { props });
  const viewport = wrapper.get(".synced-content").element.parentElement!;
  const scroll = vi.spyOn(viewport, "scrollTo");
  const first = wrapper.findAll(".lyrics-line")[0].element;
  vi.spyOn(first, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 150, 100, 40),
  );
  viewport.dispatchEvent(new TouchEvent("touchstart"));
  viewport.dispatchEvent(new TouchEvent("touchmove"));
  const outside = { identifier: 1, target: document.body } as unknown as Touch;
  viewport.dispatchEvent(new TouchEvent("touchend", { touches: [outside] }));
  await vi.advanceTimersByTimeAsync(5100);
  expect(scroll).toHaveBeenCalledWith({ top: 170, behavior: "smooth" });
  wrapper.unmount();
});

it("does not resume following while a finger rests on the lyrics", async () => {
  vi.useFakeTimers();
  const wrapper = mount(LyricsViewer, { props });
  const viewport = wrapper.get(".synced-content").element.parentElement!;
  const scroll = vi.spyOn(viewport, "scrollTo");
  const first = wrapper.findAll(".lyrics-line")[0].element;
  vi.spyOn(first, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 150, 100, 40),
  );
  viewport.dispatchEvent(new TouchEvent("touchstart"));
  viewport.dispatchEvent(new TouchEvent("touchmove"));
  await vi.advanceTimersByTimeAsync(10000);
  expect(scroll).not.toHaveBeenCalled();
  viewport.dispatchEvent(new TouchEvent("touchend"));
  await vi.advanceTimersByTimeAsync(4900);
  expect(scroll).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200);
  expect(scroll).toHaveBeenCalledWith({ top: 170, behavior: "smooth" });
  wrapper.unmount();
});

it("follows the latest line only after scrolling has stopped for five seconds", async () => {
  vi.useFakeTimers();
  const wrapper = mount(LyricsViewer, { props });
  const viewport = wrapper.get(".synced-content").element.parentElement!;
  const scroll = vi.spyOn(viewport, "scrollTo");
  const third = wrapper.findAll(".lyrics-line")[2].element;
  vi.spyOn(third, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 150, 100, 40),
  );
  viewport.dispatchEvent(new WheelEvent("wheel"));
  await wrapper.setProps({ position: 6 });
  await vi.advanceTimersByTimeAsync(4000);
  viewport.dispatchEvent(new Event("scroll"));
  await wrapper.setProps({ position: 11 });
  await vi.advanceTimersByTimeAsync(4000);
  expect(scroll).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  expect(scroll).toHaveBeenCalledWith({ top: 170, behavior: "smooth" });
  wrapper.unmount();
});
