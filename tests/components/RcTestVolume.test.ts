import RcTestVolume from "@/components/room-correction/RcTestVolume.vue";
import { Slider } from "@/components/ui/slider";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

enableAutoUnmount(afterEach);

const session = (overrides: Partial<RoomCorrectionSession> = {}) =>
  roomCorrectionSession({ state: "ready", ...overrides });

function mountVolume(current: RoomCorrectionSession, live = false) {
  return mount(RcTestVolume, {
    props: { session: current, live },
    global: { mocks: { $t: (key: string) => key } },
  });
}

describe("RcTestVolume", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends the volume once on release, not while it is dragged", async () => {
    vi.useFakeTimers();
    const wrapper = mountVolume(session());
    const slider = wrapper.findComponent(Slider);

    slider.vm.$emit("update:modelValue", [35]);
    slider.vm.$emit("update:modelValue", [42]);
    await vi.runAllTimersAsync();
    expect(wrapper.emitted("setVolume")).toBeUndefined();

    slider.vm.$emit("valueCommit", [42]);
    await vi.runAllTimersAsync();
    expect(wrapper.emitted("setVolume")).toEqual([[42]]);
  });

  it("sends the volume while it is dragged when the test noise plays", () => {
    const wrapper = mountVolume(session({ state: "level" }), true);

    wrapper.findComponent(Slider).vm.$emit("update:modelValue", [35]);

    expect(wrapper.emitted("setVolume")).toEqual([[35]]);
  });

  it("keeps the dragged volume when the session reports an older one", async () => {
    const wrapper = mountVolume(session({ state: "level" }), true);
    const slider = wrapper.findComponent(Slider);

    slider.vm.$emit("update:modelValue", [42]);
    await wrapper.setProps({
      session: session({ state: "level", volume: 35 }),
    });

    expect(slider.props("modelValue")).toEqual([42]);
  });

  it("steps the volume toward a tap on the track instead of jumping there", async () => {
    vi.useFakeTimers();
    const wrapper = mountVolume(session({ state: "level" }), true);
    const slider = wrapper.find('[data-slot="slider"]');
    const thumb = wrapper.find('[data-slot="slider-thumb"]');
    vi.spyOn(slider.element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 300, 32),
    );
    vi.spyOn(thumb.element, "getBoundingClientRect").mockReturnValue(
      new DOMRect(74, 0, 32, 32),
    );

    const track = wrapper.find('[data-slot="slider-track"]');
    await track.trigger("pointerdown", { clientX: 280, pointerId: 1 });
    await track.trigger("pointerup", { clientX: 280, pointerId: 1 });
    await vi.runAllTimersAsync();

    expect(wrapper.emitted("setVolume")).toEqual([[31]]);
  });

  const press = (
    wrapper: ReturnType<typeof mountVolume>,
    key: string,
    shiftKey = false,
  ) =>
    wrapper
      .find('[data-slot="slider-thumb"]')
      .trigger("keydown", { key, shiftKey });

  it.each([
    ["End", false],
    ["PageUp", false],
    ["ArrowUp", true],
    ["ArrowRight", true],
  ])(
    "turns the test noise up by one step for %s (shift: %s)",
    async (key, shift) => {
      vi.useFakeTimers();
      const wrapper = mountVolume(session({ state: "level" }), true);

      await press(wrapper, key, shift);
      await vi.runAllTimersAsync();

      const sent = wrapper.emitted("setVolume")!.flat();
      expect(new Set(sent)).toEqual(new Set([31]));
    },
  );

  it("lets a key turn the test noise down at once", async () => {
    vi.useFakeTimers();
    const wrapper = mountVolume(session({ state: "level" }), true);

    await press(wrapper, "Home");
    await vi.runAllTimersAsync();

    expect(wrapper.emitted("setVolume")!.at(-1)).toEqual([1]);
  });

  it("lets a drag after a key press go as far as it does", async () => {
    vi.useFakeTimers();
    const wrapper = mountVolume(session({ state: "level" }), true);

    await press(wrapper, "End");
    wrapper.findComponent(Slider).vm.$emit("update:modelValue", [45]);
    await vi.runAllTimersAsync();

    expect(wrapper.emitted("setVolume")!.flat()).toContain(45);
  });

  it("hides the volume once the server takes no new one", async () => {
    const wrapper = mountVolume(session());
    expect(wrapper.findComponent(Slider).exists()).toBe(true);

    await wrapper.setProps({ session: session({ can_set_volume: false }) });

    expect(wrapper.findComponent(Slider).exists()).toBe(false);
  });
});
