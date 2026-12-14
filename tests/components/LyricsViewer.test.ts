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

it("seeks to the line's playback time including the sync correction", async () => {
  const wrapper = mount(LyricsViewer, { props: { ...props, offset: -2 } });
  await wrapper.findAll("button")[2].trigger("click");
  expect(wrapper.emitted("seek")).toEqual([[12]]);
  wrapper.unmount();
});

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
  expect(lines[0].classes()).not.toContain("lyrics-line--hidden");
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
