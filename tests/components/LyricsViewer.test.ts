import { mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import LyricsViewer from "@/components/LyricsViewer.vue";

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
