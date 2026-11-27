import RcResultStep from "@/components/room-correction/RcResultStep.vue";
import RcSoundSetting from "@/components/room-correction/RcSoundSetting.vue";
import type {
  RoomCorrectionResult,
  RoomCorrectionSession,
} from "@/composables/room-correction/types";
import { eventbus } from "@/plugins/eventbus";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRouter, createWebHistory } from "vue-router";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

enableAutoUnmount(afterEach);

const confirmations = vi.fn();
eventbus.on("deleteConfirmationDialog", confirmations);
afterEach(() => confirmations.mockReset());

async function confirm() {
  await confirmations.mock.calls.at(-1)![0].onConfirm();
  await flushPromises();
}

type ResultSession = RoomCorrectionSession & { result: RoomCorrectionResult };

const RESULT = roomCorrectionResult();
const sessionWith = (
  overrides: Partial<RoomCorrectionSession> = {},
  result: Partial<RoomCorrectionResult> = {},
): ResultSession => ({
  ...roomCorrectionSession({ state: "result", ...overrides }),
  result: { ...RESULT, ...result },
});
const SESSION = sessionWith();

async function mountStep(session = SESSION, designing = false) {
  const runPreview = vi.fn(() => Promise.resolve(true));
  const router = createRouter({
    history: createWebHistory(),
    routes: [{ path: "/", component: { render: () => null } }],
  });
  await router.push("/");
  const wrapper = mount(RcResultStep, {
    props: {
      session,
      playerName: "Living room",
      designing,
      runPreview,
    },
    global: { plugins: [i18n, router] },
    attachTo: document.body,
  });
  const button = (label: string) =>
    wrapper.findAll("button").find((item) => item.text() === label)!;
  const preset = (label: string) =>
    wrapper.findAll("button").find((item) => item.text().startsWith(label));
  const listen = (label: "Off" | "On") =>
    wrapper.findAll('[role="radio"]').find((item) => item.text() === label)!;
  const state = () => wrapper.find('[data-testid="correction-state"]').text();
  const click = async (label: string) => {
    await button(label).trigger("click");
    await flushPromises();
  };
  const openAdjust = () => click("Adjust the sound");
  const goBack = async () => {
    await wrapper.find('button[aria-label="Back"]').trigger("click");
    await flushPromises();
  };
  await flushPromises();
  return {
    wrapper,
    router,
    runPreview,
    state,
    button,
    preset,
    listen,
    click,
    openAdjust,
    goBack,
  };
}

describe("RcResultStep", () => {
  it("switches between Off and the selected version", async () => {
    const { runPreview, listen, state } = await mountStep();
    runPreview.mockReturnValue(new Promise(() => {}));

    await listen("On").trigger("click");
    await listen("Off").trigger("click");
    await listen("Off").trigger("click");

    expect(runPreview.mock.calls).toEqual([["parametric"], ["off"]]);
    expect(state()).toBe(
      "Switching. Some speakers take a few seconds to change.",
    );
  });

  it("says that a switch takes a moment until the server tells it is heard", async () => {
    const { wrapper, state } = await mountStep(
      sessionWith({ preview: "parametric", preview_switching: true }),
    );
    expect(state()).toBe(
      "Switching. Some speakers take a few seconds to change.",
    );

    await wrapper.setProps({ session: sessionWith({ preview: "parametric" }) });

    expect(state()).toBe("This is what you hear now.");
  });

  it("leaves Adjust with the back arrow", async () => {
    const { wrapper, openAdjust, goBack } = await mountStep();
    await openAdjust();
    expect(wrapper.text()).toContain("Character");

    await goBack();
    expect(wrapper.text()).toContain("Sounds good, save it");
  });

  it("takes the keyboard along when the screen changes", async () => {
    const { wrapper, button, openAdjust } = await mountStep();
    button("Adjust the sound").element.focus();

    await openAdjust();

    expect(document.activeElement).toBe(wrapper.element);
  });

  it("notes that the correction plays quieter only while something is compared", async () => {
    const quieter = { quieter_db: { parametric: 3 } };
    const { wrapper } = await mountStep(sessionWith({}, quieter));
    expect(wrapper.text()).toContain("Nothing is playing");
    expect(wrapper.text()).not.toContain("playing on");
    expect(wrapper.text()).not.toContain("a little quieter");

    await wrapper.setProps({
      session: sessionWith({ preview: "parametric" }, quieter),
    });
    expect(wrapper.text()).toContain("a little quieter");
  });

  it("discards a measurement only once the user confirms", async () => {
    const { wrapper, click } = await mountStep();

    await click("Discard");
    expect(wrapper.emitted("discard")).toBeUndefined();

    await confirm();
    expect(wrapper.emitted("discard")).toHaveLength(1);
  });

  it("shows a sound change until the server designed it, then the server's sound", async () => {
    const { wrapper, state, preset, openAdjust } = await mountStep();
    await openAdjust();

    wrapper.findComponent(RcSoundSetting).vm.$emit("change", {
      preset: "warm",
    });
    await wrapper.setProps({ designing: true });
    expect(preset("Warm")!.attributes("aria-pressed")).toBe("true");
    expect(state()).toBe("Updating the correction.");

    // the server refused the change and keeps the neutral sound
    await wrapper.setProps({ designing: false });

    expect(wrapper.emitted("design")).toEqual([[{ preset: "warm" }]]);
    expect(preset("Neutral")!.attributes("aria-pressed")).toBe("true");
  });

  it("offers Reference only while the presets follow the speaker, unless it plays", async () => {
    const { wrapper, preset, openAdjust } = await mountStep();
    await openAdjust();
    expect(preset("Reference")).toBeUndefined();

    await wrapper.setProps({
      session: sessionWith({}, { follows_speaker: true }),
    });
    expect(preset("Reference")).toBeDefined();

    await wrapper.setProps({
      session: sessionWith(
        {},
        {
          design: {
            ...RESULT.design,
            sound: { preset: "reference", bass_db: 0, treble_db: 0 },
          },
        },
      ),
    });
    expect(preset("Reference")!.attributes("aria-pressed")).toBe("true");
  });

  it("shows the server's bass after a refused change made with the keyboard", async () => {
    const { wrapper, openAdjust } = await mountStep();
    await openAdjust();
    const bass = wrapper.find('[role="slider"][aria-label="Bass"]');
    await bass.trigger("keydown", { key: "End" });
    expect(bass.attributes("aria-valuetext")).toBe("+15 dB");

    await wrapper.setProps({ designing: true });
    await wrapper.setProps({ designing: false });

    expect(bass.attributes("aria-valuetext")).toBe("0 dB");
  });
});
