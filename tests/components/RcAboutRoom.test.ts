import RcAboutRoom from "@/components/room-correction/RcAboutRoom.vue";
import RcRoomResponse from "@/components/room-correction/RcRoomResponse.vue";
import type { AboutRoomView } from "@/helpers/about_room";
import { AudioChannel } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { nextTick } from "vue";

const VIEW: AboutRoomView = {
  room: {
    freq_hz: [50, 129, 1000],
    channels: { FL: { before_db: [0, 12, 0], after_db: [0, 2, 0] } },
  },
  ringing: [
    { freq_hz: 50, channels: [AudioChannel.FL], before_s: 0.4, after_s: 0.1 },
    { freq_hz: 129, channels: [AudioChannel.FL], before_s: 0.3, after_s: 0.09 },
  ],
  centering: null,
  timing: null,
  summary: { corrected_range_hz: [40, 8000], unchanged_ranges_hz: [] },
  reflections: [],
  speakerBass: false,
  earlySound: {},
  variant: "parametric",
  seat: true,
};

// longer than a note takes to follow the mouse
const SETTLED_MS = 400;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function mountView() {
  vi.useFakeTimers();
  const wrapper = mount(RcAboutRoom, {
    props: { view: VIEW },
    global: { plugins: [i18n], stubs: { RcRoomResponse: true } },
    attachTo: document.body,
  });
  onTestFinished(() => wrapper.unmount());
  const chart = wrapper.findComponent(RcRoomResponse);
  const openNote = () => chart.props("openNote");
  const hover = async (number: number | null, ms = SETTLED_MS) => {
    chart.vm.$emit("hover", number);
    vi.advanceTimersByTime(ms);
    await nextTick();
  };
  return { wrapper, chart, openNote, hover };
}

describe("RcAboutRoom", () => {
  it("opens the note of a hovered number, not of one the mouse only crosses", async () => {
    const { openNote, hover } = mountView();

    await hover(1, 30);
    await hover(null);
    expect(openNote()).toBeNull();

    await hover(1);
    expect(openNote()).toBe(1);
  });

  it("goes from one number to the next without closing the note in between", async () => {
    const { openNote, hover } = mountView();
    await hover(1);

    await hover(null, 200);
    expect(openNote()).toBe(1);
    await hover(2);
    expect(openNote()).toBe(2);

    await hover(null);
    expect(openNote()).toBeNull();
  });

  it("keeps a clicked note while the mouse moves on, until a click elsewhere", async () => {
    const { wrapper, chart, openNote, hover } = mountView();
    await hover(1);
    chart.vm.$emit("pin", 1);
    await hover(null);
    expect(openNote()).toBe(1);

    await hover(2);
    await hover(null);
    expect(openNote()).toBe(1);

    // a finger that scrolls never sends the pointerup of a tap
    await wrapper.find("h4").trigger("pointerdown");
    expect(openNote()).toBe(1);
    await wrapper.find("h4").trigger("pointerup");
    expect(openNote()).toBeNull();
  });

  it("shows a clicked note under the buttons too, for phones, and scrolls to it", async () => {
    const { wrapper, chart, hover } = mountView();
    const scrolledTo = vi.fn();
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(
      scrolledTo,
    );

    await hover(1);
    expect(wrapper.get('[role="note"]').text()).toContain("rings at 50 Hz");
    expect(scrolledTo).not.toHaveBeenCalled();

    chart.vm.$emit("pin", 1);
    await nextTick();
    expect(scrolledTo).toHaveBeenCalledOnce();

    // a real tap sends its pointerup before the click
    const showAfter = wrapper
      .findAll("button")
      .find((button) => button.text() === "After correction")!;
    await showAfter.trigger("pointerup");
    await showAfter.trigger("click");
    expect(wrapper.get('[role="note"]').text()).toContain("under control");
  });

  it("opens and closes a note with the buttons, as the keyboard does", async () => {
    const { wrapper, openNote } = mountView();
    const button = wrapper.find("button[data-finding]");

    await button.trigger("click");
    expect(openNote()).toBe(1);
    expect(button.attributes("aria-pressed")).toBe("true");

    await button.trigger("click");
    expect(openNote()).toBeNull();
  });

  it("tells the speakers apart by a dashed line, not by color alone", () => {
    const curves = VIEW.room.channels.FL!;
    const wrapper = mount(RcAboutRoom, {
      props: {
        view: {
          ...VIEW,
          room: { ...VIEW.room, channels: { FL: curves, FR: curves } },
        },
      },
      global: { plugins: [i18n], stubs: { RcRoomResponse: true } },
    });
    onTestFinished(() => wrapper.unmount());

    expect(
      wrapper
        .findAll("svg line")
        .map((line) => line.attributes("stroke-dasharray")),
    ).toEqual([undefined, "6 4"]);
  });

  it("advises against echoes only when it found one", async () => {
    const earlySound = { FL: { ms: [0, 5], db: [0, -8] } };
    const wrapper = mount(RcAboutRoom, {
      props: { view: { ...VIEW, earlySound } },
      global: {
        plugins: [i18n],
        stubs: { RcRoomResponse: true, RcEarlySound: true },
      },
    });
    onTestFinished(() => wrapper.unmount());
    expect(wrapper.text()).toContain("The first moments after a sound");
    expect(wrapper.text()).not.toContain("Something soft");

    const echo = { extra_cm: 170, channels: [], spots: 3, spots_total: 5 };
    await wrapper.setProps({
      view: { ...VIEW, earlySound, reflections: [echo] },
    });
    expect(wrapper.text()).toContain("Something soft on that surface can");
  });

  it("shows the room after the correction, and names the seat only for one", async () => {
    const wrapper = mount(RcAboutRoom, {
      props: { view: { ...VIEW, seat: false } },
      global: { plugins: [i18n], stubs: { RcRoomResponse: true } },
    });
    const chart = wrapper.findComponent(RcRoomResponse);
    expect(chart.props("after")).toBe(false);
    expect(wrapper.text()).toContain("sound in your room");
    expect(wrapper.text()).not.toContain("at your seat");

    await wrapper
      .findAll("button")
      .find((button) => button.text() === "After correction")!
      .trigger("click");

    expect(chart.props("after")).toBe(true);
    expect(wrapper.text()).toContain("What we expect after correction");
    wrapper.unmount();
  });
});
