import RcMeasureStep from "@/components/room-correction/RcMeasureStep.vue";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { AudioChannel } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const SESSION = roomCorrectionSession({
  state: "measuring",
  next_spot: 0,
  spot_hint: "seat",
  can_finish: false,
  spots: [],
  sweep: {
    channel: AudioChannel.FR,
    repeat: 0,
    repeats: 3,
    level_check: true,
  },
});

describe("RcMeasureStep", () => {
  it("words the seat for a microphone on a stand when the desktop app records", () => {
    const waiting = { ...SESSION, state: "ready", sweep: null } as const;
    const hintOf = (session: RoomCorrectionSession) =>
      mount(RcMeasureStep, {
        props: { session, busy: false },
        global: { plugins: [i18n] },
      }).text();

    expect(hintOf(waiting)).toContain("hold the phone at ear height");
    expect(
      hintOf({
        ...waiting,
        capture: {
          connected: true,
          platform: "desktop",
          model: "UMC202HD",
          level_dbfs: null,
        },
      }),
    ).toContain("Put the microphone where your head is");
  });

  it("shows a general hint for a spot hint it does not know", () => {
    const wrapper = mount(RcMeasureStep, {
      props: {
        session: {
          ...SESSION,
          state: "ready",
          sweep: null,
          spot_hint: "unknown",
        },
        busy: false,
      },
      global: { plugins: [i18n] },
    });

    expect(wrapper.text()).toContain("Move the microphone to the next spot.");
  });

  it("shows the quieter sweep as a level check after every repeat", () => {
    const wrapper = mount(RcMeasureStep, {
      props: { session: SESSION, busy: false },
      global: { plugins: [i18n] },
    });
    const sweeps = wrapper.findAll("span.transition-colors");

    expect(wrapper.text()).toContain(
      "Checking how the right speaker sounds when it plays quieter",
    );
    expect(sweeps).toHaveLength(6);
    expect(sweeps.every((sweep) => sweep.classes("bg-primary"))).toBe(true);
  });

  it("sends the user back to a spot whose check asked again later", () => {
    const session: RoomCorrectionSession = {
      ...SESSION,
      state: "spot_done",
      sweep: null,
      next_spot: 1,
      spots: [
        { index: 0, status: "ok", issues: [] },
        { index: 1, status: "repeat", issues: [] },
        { index: 2, status: "analyzing", issues: [] },
      ],
    };
    const wrapper = mount(RcMeasureStep, {
      props: { session, busy: false },
      global: { plugins: [i18n] },
    });

    expect(wrapper.text()).toContain(
      "Spot 2 needs another try. Go back to that spot",
    );
    expect(wrapper.text()).toContain("Measure spot 2");
  });

  it("offers to measure an unsteady last spot again until it is chosen", async () => {
    const unsteady = {
      code: "phone_unsteady",
      severity: "info",
      channel: null,
      spot: null,
      cause: null,
      ranges_hz: null,
    } as const;
    const session: RoomCorrectionSession = {
      ...SESSION,
      state: "spot_done",
      sweep: null,
      next_spot: 2,
      issues: [unsteady],
      spots: [
        { index: 0, status: "ok", issues: [] },
        { index: 1, status: "ok", issues: [unsteady] },
      ],
    };
    const wrapper = mount(RcMeasureStep, {
      props: { session, busy: false },
      global: { plugins: [i18n] },
    });
    const again = () =>
      wrapper
        .findAll("button")
        .find((button) => button.text().includes("Measure spot 2 again"));

    await again()!.trigger("click");
    expect(wrapper.emitted("measureAgain")).toEqual([[1]]);

    await wrapper.setProps({ session: { ...session, next_spot: 1 } });
    expect(again()).toBeUndefined();

    await wrapper.setProps({
      session: {
        ...session,
        spots: [
          { index: 0, status: "repeat", issues: [] },
          { index: 1, status: "ok", issues: [unsteady] },
        ],
      },
    });
    expect(again()).toBeUndefined();
  });

  it("sends the user back to a kept spot chosen to measure again, not to a new one", () => {
    const wrapper = mount(RcMeasureStep, {
      props: {
        session: {
          ...SESSION,
          mode: "room",
          state: "spot_done",
          sweep: null,
          next_spot: 1,
          spot_hint: "room_other",
          spots: [
            { index: 0, status: "ok", issues: [] },
            { index: 1, status: "ok", issues: [] },
          ],
        },
        busy: false,
      },
      global: { plugins: [i18n] },
    });

    expect(wrapper.text()).toContain("Go back to spot 2 and measure it again.");
    expect(wrapper.text()).not.toContain("another spot");
  });

  it("explains the soft sound only while the test tones play", async () => {
    const wrapper = mount(RcMeasureStep, {
      props: { session: SESSION, busy: false },
      global: { plugins: [i18n] },
    });
    expect(wrapper.text()).toContain("A soft steady sound plays along");

    await wrapper.setProps({ session: { ...SESSION, state: "spot_done" } });
    expect(wrapper.text()).not.toContain("A soft steady sound plays along");
  });

  it("names no spot while working out the correction", () => {
    const session: RoomCorrectionSession = {
      ...SESSION,
      state: "computing",
      sweep: null,
      next_spot: 5,
      spots: [0, 1, 2, 3, 4].map((index) => ({
        index,
        status: "ok",
        issues: [],
      })),
    };
    const wrapper = mount(RcMeasureStep, {
      props: { session, busy: false },
      global: { plugins: [i18n] },
    });

    expect(wrapper.text()).toContain("Working out the correction");
    expect(wrapper.text()).not.toContain("Spot 6");
  });

  it("offers Skip and Measure only as far as the server allows them", async () => {
    const session: RoomCorrectionSession = {
      ...SESSION,
      state: "spot_done",
      sweep: null,
      next_spot: 1,
      spots: [{ index: 0, status: "ok", issues: [] }],
    };
    const wrapper = mount(RcMeasureStep, {
      props: { session, busy: false },
      global: { plugins: [i18n] },
    });
    const button = (label: string) =>
      wrapper.findAll("button").find((item) => item.text() === label);
    expect(button("Skip this spot")).toBeDefined();
    expect(button("Measure spot 2")!.attributes("disabled")).toBeUndefined();

    await wrapper.setProps({
      session: { ...session, can_skip: false, can_measure: false },
    });

    expect(button("Skip this spot")).toBeUndefined();
    expect(button("Measure spot 2")!.attributes("disabled")).toBeDefined();
  });
});
