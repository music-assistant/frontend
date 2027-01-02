import RcLevelStep from "@/components/room-correction/RcLevelStep.vue";
import RcMeasureStep from "@/components/room-correction/RcMeasureStep.vue";
import RcMicStep from "@/components/room-correction/RcMicStep.vue";
import RcPhoneCheckStep from "@/components/room-correction/RcPhoneCheckStep.vue";
import RcResultFlow from "@/components/room-correction/RcResultFlow.vue";
import RcScreenHeader from "@/components/room-correction/RcScreenHeader.vue";
import RcSetupStep from "@/components/room-correction/RcSetupStep.vue";
import RcStatusPanel from "@/components/room-correction/RcStatusPanel.vue";
import RcStepIndicator from "@/components/room-correction/RcStepIndicator.vue";
import RcStoppedStep from "@/components/room-correction/RcStoppedStep.vue";
import { Alert } from "@/components/ui/alert";
import RoomCorrectionWizard from "@/components/room-correction/RoomCorrectionWizard.vue";
import type {
  RoomCorrectionSession,
  RoomCorrectionState,
} from "@/composables/room-correction/types";
import {
  enableAutoUnmount,
  flushPromises,
  shallowMount,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick, type Ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import {
  minimizedSession,
  minimizeSession,
  restoreSession,
} from "@/composables/room-correction/useMinimizedSession";
import { ApiCommandError } from "@/plugins/api/errors";
import { eventbus } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { $t } from "@/plugins/i18n";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

enableAutoUnmount(afterEach);
afterEach(() => localStorage.clear());

const confirmations = vi.fn();
eventbus.on("deleteConfirmationDialog", confirmations);

const { state, client, companion } = vi.hoisted(() => ({
  state: {
    session: null as RoomCorrectionSession | null,
    live: null as unknown as Ref<RoomCorrectionSession | null>,
    refusal: null as string | null,
    cancelFails: false,
    resumeFails: false,
    start: vi.fn(),
    resume: vi.fn(),
    join: vi.fn(),
    edit: vi.fn(),
    discard: vi.fn<() => void>(),
    detach: vi.fn(),
    isDetached: (): boolean => false,
    cancel: vi.fn<() => void>(),
    saves: false as boolean | Promise<boolean>,
  },
  client: {
    get: vi.fn(),
    list: vi.fn(),
    finish: vi.fn(),
    stopLevel: vi.fn(),
    subscribe: vi.fn(() => () => {}),
    listCalibrations: vi.fn(),
    setCalibration: vi.fn(),
  },
  companion: {
    listCompanionAudioInputs: vi.fn(),
    startCompanionCapture: vi.fn(),
    stopCompanionCapture: vi.fn(),
  },
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
vi.mock(import("@/plugins/companion"), async (importOriginal) => ({
  ...(await importOriginal()),
  ...companion,
}));

vi.mock(
  import("@/composables/room-correction/useRoomCorrectionSession"),
  async (importOriginal) => {
    const { computed, ref } = await import("vue");
    return {
      ...(await importOriginal()),
      useRoomCorrectionSession: () => {
        const session = ref(state.session);
        state.live = session;
        const detached = ref(false);
        state.isDetached = () => detached.value;
        const end = (spy: () => void) => async () => {
          spy();
          if (!state.cancelFails) session.value = null;
        };
        return {
          session,
          busy: computed(() => false),
          refusal: ref(state.refusal),
          detached,
          run: async (action: () => Promise<unknown>) => {
            await action();
            return true;
          },
          start: state.start,
          resume: vi.fn(async (sessionId: string) => {
            state.resume(sessionId);
            return !state.resumeFails;
          }),
          join: vi.fn(async (sessionId: string) => {
            state.join(sessionId);
            detached.value = true;
            return true;
          }),
          edit: state.edit,
          detach: state.detach,
          cancel: end(state.cancel),
          discard: end(state.discard),
          save: vi.fn(async () => {
            const saved = await state.saves;
            if (saved) {
              session.value = roomCorrectionSession({ state: "applied" });
            }
            return saved;
          }),
        };
      },
    };
  },
);

const sessionIn = (
  sessionState: RoomCorrectionState,
  overrides: Partial<RoomCorrectionSession> = {},
) => roomCorrectionSession({ state: sessionState, ...overrides });

const PHONE = {
  connected: true,
  platform: "android",
  model: "Galaxy S23",
  level_dbfs: null,
} as const;
const DESKTOP = { ...PHONE, platform: "desktop" } as const;

// this computer records the session, as a page before a reload left it
const recordHere = (sessionId = "session-1") =>
  sessionStorage.setItem("room_correction_recorded_session", sessionId);

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  state.refusal = null;
  state.cancelFails = false;
  state.saves = false;
  // the desktop app; a browser answers null
  companion.listCompanionAudioInputs.mockResolvedValue([]);
  state.resumeFails = false;
  companion.stopCompanionCapture.mockResolvedValue(undefined);
  client.finish.mockResolvedValue(undefined);
});

const memoryRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: { render: () => null } }],
  });

function mountWizard(
  current: RoomCorrectionSession | null,
  props: {
    editProfileId?: string;
    resumeSessionId?: string;
    joinSessionId?: string;
  } = {},
  router = memoryRouter(),
) {
  state.session = current;
  return shallowMount(RoomCorrectionWizard, {
    props: {
      playerId: "player-1",
      playerName: "Living room",
      ...props,
    },
    global: {
      mocks: { $t: (key: string) => key },
      plugins: [router],
      renderStubDefaultSlot: true,
    },
  });
}

const confirmDrop = vi.fn<(drop: () => Promise<void>) => void>();
// a saved correction with unsaved changes
const ChangedStep = defineComponent({
  name: "RcResultStep",
  emits: ["save"],
  setup(_, { expose }) {
    expose({ variant: "parametric", hasChanges: true, confirmDrop });
    return () => null;
  },
});

async function mountChanged(
  props: { editProfileId?: string; joinSessionId?: string } = {
    editProfileId: "profile-1",
  },
) {
  state.session = sessionIn("result", {
    profile_id: "profile-1",
    result: roomCorrectionResult(),
  });
  const wrapper = shallowMount(RoomCorrectionWizard, {
    props: { playerId: "player-1", playerName: "Living room", ...props },
    global: {
      mocks: { $t: (key: string) => key },
      plugins: [
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: "/", component: { render: () => null } }],
        }),
      ],
      stubs: { RcResultFlow: false, RcResultStep: ChangedStep },
      renderStubDefaultSlot: true,
    },
  });
  await flushPromises();
  return wrapper;
}

describe("RoomCorrectionWizard", () => {
  it("opens no setup on a client that cannot record", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    const wrapper = mountWizard(null);
    await flushPromises();

    expect(wrapper.findComponent(RcSetupStep).exists()).toBe(false);
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("opens the setup in the desktop app, also without a microphone yet", async () => {
    const wrapper = mountWizard(null);
    await flushPromises();

    expect(wrapper.findComponent(RcSetupStep).exists()).toBe(true);
    expect(wrapper.emitted("close")).toBeUndefined();
  });

  it.each<[string, RoomCorrectionSession | null]>([
    ["before a session", null],
    ["while it waits for a microphone", sessionIn("waiting_for_mic")],
    ["between the spots", sessionIn("spot_done")],
  ])("is titled after the measuring %s", (_, current) => {
    const wrapper = mountWizard(current);

    expect(wrapper.getComponent(RcScreenHeader).props("title")).toBe(
      $t("room_correction.profiles.measure"),
    );
  });

  it("keeps its title when adjusting a saved correction fails", () => {
    const wrapper = mountWizard(
      sessionIn("failed", { profile_id: "profile-1" }),
    );

    expect(wrapper.getComponent(RcScreenHeader).props("title")).toBe(
      $t("room_correction.adjust_sound"),
    );
  });

  it("shows no measuring steps once adjusting a saved correction stopped", () => {
    const wrapper = mountWizard(
      sessionIn("cancelled", {
        profile_id: "profile-1",
        error: "unknown_session",
      }),
      { editProfileId: "profile-1" },
    );

    expect(wrapper.findComponent(RcStepIndicator).exists()).toBe(false);
    expect(wrapper.attributes("aria-label")).toBe(
      $t("room_correction.steps.result"),
    );
    expect(wrapper.getComponent(RcScreenHeader).props("title")).toBe(
      $t("room_correction.adjust_sound"),
    );
    expect(wrapper.getComponent(RcStoppedStep).props("message")).toBe(
      $t("room_correction.errors.unknown_session_adjust"),
    );
  });

  // Escape and the browser's Back come through here
  it("drops unsaved changes and leaves only once the user confirms", async () => {
    const wrapper = await mountChanged();
    const leave = vi.fn();

    expect(wrapper.vm.confirmLeave(leave)).toBe(false);
    expect(state.discard).not.toHaveBeenCalled();
    await confirmDrop.mock.calls[0][0]();

    expect(state.discard).toHaveBeenCalledOnce();
    expect(leave).toHaveBeenCalledOnce();
  });

  it("keeps the user on the page when dropping the changes fails", async () => {
    state.cancelFails = true;
    const wrapper = await mountChanged();
    const leave = vi.fn();

    wrapper.vm.confirmLeave(leave);
    await confirmDrop.mock.calls[0][0]();

    expect(state.discard).toHaveBeenCalledOnce();
    expect(leave).not.toHaveBeenCalled();
    expect(wrapper.findComponent(RcResultFlow).exists()).toBe(true);
  });

  it("leaves changes of a session another device runs without asking", async () => {
    const wrapper = await mountChanged({ joinSessionId: "session-1" });

    expect(wrapper.vm.confirmLeave(vi.fn())).toBe(true);
    expect(confirmDrop).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "holds back leaving while it saves, without a question (saved: %s)",
    async (saved) => {
      let answer!: (saved: boolean) => void;
      state.saves = new Promise((resolve) => (answer = resolve));
      const wrapper = await mountChanged();
      const leave = vi.fn();

      wrapper.findComponent(ChangedStep).vm.$emit("save");
      await nextTick();
      expect(wrapper.vm.confirmLeave(leave)).toBe(false);
      expect(confirmDrop).not.toHaveBeenCalled();

      answer(saved);
      await flushPromises();
      expect(wrapper.emitted("close")).toEqual(saved ? [[]] : undefined);
      expect(leave).not.toHaveBeenCalled();
      // saved, the page is free to close, else the changes are asked about again
      expect(wrapper.vm.confirmLeave(leave)).toBe(saved);
      expect(confirmDrop).toHaveBeenCalledTimes(saved ? 0 : 1);
    },
  );

  it.each<RoomCorrectionState>(["spot_done", "waiting_for_mic"])(
    "asks before leaving a %s measurement",
    (sessionState) => {
      const wrapper = mountWizard(sessionIn(sessionState));
      const leave = vi.fn();

      expect(wrapper.vm.confirmLeave(leave)).toBe(false);
      expect(confirmations).toHaveBeenCalledOnce();
      expect(leave).not.toHaveBeenCalled();
    },
  );

  it("leaves after Stop measuring stopped the measurement", async () => {
    const wrapper = mountWizard(sessionIn("spot_done"));
    const leave = vi.fn();
    wrapper.vm.confirmLeave(leave);

    await confirmations.mock.calls[0][0].onConfirm();
    await flushPromises();

    expect(state.cancel).toHaveBeenCalled();
    expect(leave).toHaveBeenCalledOnce();
  });

  it("lets the user leave a result without asking", () => {
    const wrapper = mountWizard(
      sessionIn("result", { result: roomCorrectionResult() }),
    );

    expect(wrapper.vm.confirmLeave(vi.fn())).toBe(true);
  });

  it("closes on Stop only once the measurement is cancelled", async () => {
    state.cancelFails = true;
    const wrapper = mountWizard(
      sessionIn("spot_done", { capture: PHONE, spots: [] }),
    );

    wrapper.findComponent(RcMeasureStep).vm.$emit("stop");
    await flushPromises();
    expect(wrapper.emitted("close")).toBeUndefined();

    state.cancelFails = false;
    wrapper.findComponent(RcMeasureStep).vm.$emit("stop");
    await flushPromises();
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("goes back to the volume step from a refused spot", async () => {
    const wrapper = mountWizard(
      sessionIn("spot_done", {
        next_spot: 0,
        capture: PHONE,
        spots: [{ index: 0, status: "repeat", issues: [] }],
      }),
    );

    wrapper.findComponent(RcMeasureStep).vm.$emit("changeVolume");
    await nextTick();

    expect(wrapper.findComponent(RcLevelStep).exists()).toBe(true);
  });

  const REFUSED_SPOT: Partial<RoomCorrectionSession> = {
    next_spot: 0,
    capture: PHONE,
    spots: [{ index: 0, status: "repeat", issues: [] }],
  };

  async function changeVolume() {
    const wrapper = mountWizard(sessionIn("spot_done", REFUSED_SPOT));
    wrapper.findComponent(RcMeasureStep).vm.$emit("changeVolume");
    await nextTick();
    return wrapper;
  }

  it.each([
    ["the volume it had", true],
    ["a new volume, which the microphone check still has to follow", false],
  ])("goes back to the refused spot with %s", async (_, phoneChecked) => {
    const wrapper = await changeVolume();
    state.live.value = sessionIn("spot_done", {
      ...REFUSED_SPOT,
      phone_checked: phoneChecked,
    });
    await nextTick();
    const level = wrapper.findComponent(RcLevelStep);
    expect(level.props("canGoBack")).toBe(true);

    level.vm.$emit("back");
    await flushPromises();

    expect(wrapper.findComponent(RcMeasureStep).exists()).toBe(true);
    expect(client.stopLevel).not.toHaveBeenCalled();
    expect(state.cancel).not.toHaveBeenCalled();
  });

  it("goes back to the refused spot only once the noise ended", async () => {
    const wrapper = await changeVolume();
    state.live.value = sessionIn("level", REFUSED_SPOT);
    await nextTick();

    wrapper.findComponent(RcLevelStep).vm.$emit("back");
    await flushPromises();
    // the server answered, but the noise still plays
    expect(client.stopLevel).toHaveBeenCalledWith("session-1");
    expect(wrapper.findComponent(RcLevelStep).props("canGoBack")).toBe(true);

    state.live.value = sessionIn("spot_done", REFUSED_SPOT);
    await flushPromises();
    expect(wrapper.findComponent(RcMeasureStep).exists()).toBe(true);
  });

  it("stays with a microphone check that began while it went back", async () => {
    const wrapper = await changeVolume();
    state.live.value = sessionIn("level", REFUSED_SPOT);
    await nextTick();
    wrapper.findComponent(RcLevelStep).vm.$emit("back");
    await flushPromises();

    const checking = { ...REFUSED_SPOT, phone_checked: false };
    state.live.value = sessionIn("phone_check", checking);
    await flushPromises();
    // the check refused the volume
    state.live.value = sessionIn("spot_done", {
      ...checking,
      checks: {
        quiet: { ok: false },
        quiet_live: null,
        level: null,
        self_test: null,
      },
      issues: [
        {
          code: "too_noisy",
          severity: "repeat",
          channel: null,
          spot: null,
          cause: null,
          ranges_hz: null,
        },
      ],
    });
    await flushPromises();

    expect(wrapper.findComponent(RcPhoneCheckStep).exists()).toBe(true);
  });

  it.each(["discard", "try again"])(
    "stops the recording it started on %s",
    async (end) => {
      companion.startCompanionCapture.mockResolvedValue(undefined);
      const wrapper = mountWizard(sessionIn("waiting_for_mic"));
      await flushPromises();
      wrapper.findComponent(RcMicStep).vm.$emit("useComputer", "mic-1", 0);
      await flushPromises();

      if (end === "discard") {
        state.live.value = sessionIn("result", {
          result: roomCorrectionResult(),
        });
        await nextTick();
        wrapper.findComponent(RcResultFlow).vm.$emit("discard");
        await flushPromises();
        expect(wrapper.emitted("close")).toHaveLength(1);
        wrapper.unmount();
      } else {
        state.live.value = sessionIn("failed");
        await nextTick();
        wrapper.findComponent(RcStoppedStep).vm.$emit("tryAgain");
      }
      await flushPromises();

      expect(companion.stopCompanionCapture.mock.calls).toEqual([
        ["session-1"],
      ]);
    },
  );

  it("finishes with the kept spots when the microphone is lost", async () => {
    const wrapper = mountWizard(
      sessionIn("waiting_for_mic", { can_finish: true }),
    );

    wrapper.findComponent(RcMicStep).vm.$emit("finish");
    await flushPromises();

    expect(client.finish).toHaveBeenCalledWith("session-1");
  });

  it("lets the desktop app stop the recording of its own session", async () => {
    recordHere();
    companion.listCompanionAudioInputs.mockResolvedValue([]);
    const wrapper = mountWizard(
      sessionIn("phone_check", {
        phone_checked: false,
        capture: { ...PHONE, platform: "desktop" },
      }),
    );
    await flushPromises();
    const check = wrapper.findComponent(RcPhoneCheckStep);
    expect(check.props("canStopCapture")).toBe(true);

    check.vm.$emit("stopComputer");
    await flushPromises();

    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
  });

  it("offers no local stop for a measurement another computer records", async () => {
    recordHere("session-0");
    const wrapper = mountWizard(
      sessionIn("phone_check", { phone_checked: false, capture: DESKTOP }),
      { joinSessionId: "session-1" },
    );
    await flushPromises();

    expect(
      wrapper.findComponent(RcPhoneCheckStep).props("canStopCapture"),
    ).toBe(false);
  });

  it("asks before leaving a measurement it opened that this computer records", async () => {
    recordHere();
    const wrapper = mountWizard(sessionIn("spot_done", { capture: DESKTOP }), {
      joinSessionId: "session-1",
    });
    await flushPromises();
    const leave = vi.fn();

    expect(wrapper.vm.confirmLeave(leave)).toBe(false);
    await flushPromises();
    expect(confirmations.mock.calls[0][0].message).toBe(
      $t("room_correction.leave.text"),
    );
    expect(companion.stopCompanionCapture).not.toHaveBeenCalled();

    await confirmations.mock.calls[0][0].onConfirm();
    await flushPromises();
    expect(state.cancel).toHaveBeenCalledOnce();
    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
    expect(leave).toHaveBeenCalledOnce();
  });

  it("asks before leaving a measurement this computer took over from a lost phone", async () => {
    companion.startCompanionCapture.mockResolvedValue(undefined);
    const wrapper = mountWizard(sessionIn("waiting_for_mic"), {
      joinSessionId: "session-1",
    });
    await flushPromises();
    expect(wrapper.vm.confirmLeave(vi.fn())).toBe(true);

    wrapper.findComponent(RcMicStep).vm.$emit("useComputer", "mic-1", 0);
    state.live.value = sessionIn("ready", { capture: DESKTOP });
    await flushPromises();

    expect(wrapper.vm.confirmLeave(vi.fn())).toBe(false);
  });

  it.each([
    ["phone", PHONE],
    ["computer", DESKTOP],
  ])(
    "leaves a measurement another %s records running, without asking",
    async (_, capture) => {
      const wrapper = mountWizard(sessionIn("measuring", { capture }), {
        joinSessionId: "session-1",
      });
      await flushPromises();

      expect(wrapper.vm.confirmLeave(vi.fn())).toBe(true);
      wrapper.unmount();
      await flushPromises();

      expect(confirmations).not.toHaveBeenCalled();
      expect(state.cancel).not.toHaveBeenCalled();
      expect(companion.stopCompanionCapture).not.toHaveBeenCalled();
    },
  );

  it("leaves a measurement a phone took over from this computer without asking", async () => {
    recordHere();
    const wrapper = mountWizard(sessionIn("measuring", { capture: PHONE }), {
      joinSessionId: "session-1",
    });
    await flushPromises();

    expect(wrapper.vm.confirmLeave(vi.fn())).toBe(true);
  });

  it("follows a session another device runs instead of taking it over", async () => {
    mountWizard(sessionIn("measuring"), { joinSessionId: "session-1" });
    await flushPromises();

    expect(state.join).toHaveBeenCalledWith("session-1");
  });

  it("asks before Cancel ends a measurement another device runs", async () => {
    const wrapper = mountWizard(
      sessionIn("phone_check", {
        phone_checked: false,
        capture: PHONE,
        spots: [],
      }),
      { joinSessionId: "session-1" },
    );
    await flushPromises();

    wrapper.findComponent(RcPhoneCheckStep).vm.$emit("cancel");
    await flushPromises();
    expect(state.cancel).not.toHaveBeenCalled();
    expect(confirmations.mock.calls[0][0]).toMatchObject({
      title: "Stop the measurement?",
      message: "The measurement on your phone ends and its spots are lost.",
    });

    await confirmations.mock.calls[0][0].onConfirm();
    expect(state.cancel).toHaveBeenCalledOnce();
  });

  it("leaves a measurement another device runs without ending it", async () => {
    const wrapper = mountWizard(sessionIn("spot_done", { capture: PHONE }), {
      joinSessionId: "session-1",
    });
    await flushPromises();

    expect(wrapper.vm.confirmLeave(vi.fn())).toBe(true);
    expect(confirmations).not.toHaveBeenCalled();
    expect(state.cancel).not.toHaveBeenCalled();
  });

  it("tells a browser that the phone's microphone went away", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    const GONE = { ...PHONE, connected: false };
    const wrapper = mountWizard(sessionIn("waiting_for_mic"), {
      joinSessionId: "session-1",
    });
    await flushPromises();
    const mic = wrapper.findComponent(RcMicStep);
    expect(mic.props("inputs")).toBeNull();
    expect(mic.props("disconnected")).toBe(false);

    state.live.value = sessionIn("waiting_for_mic", { capture: GONE });
    await nextTick();
    expect(mic.props("disconnected")).toBe(true);

    // an older error says nothing about the microphone
    state.live.value = sessionIn("waiting_for_mic", {
      capture: GONE,
      error: "playback_failed",
    });
    await nextTick();
    expect(mic.props("disconnected")).toBe(true);

    // the session's error already says so
    state.live.value = sessionIn("waiting_for_mic", {
      capture: GONE,
      error: "capture_lost",
    });
    await nextTick();
    expect(mic.props("disconnected")).toBe(false);
    expect(wrapper.findComponent(Alert).exists()).toBe(true);
  });

  it("starts no measurement of its own in a browser after one it followed failed", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    const wrapper = mountWizard(
      sessionIn("failed", { error: "analysis_failed" }),
      { joinSessionId: "session-1" },
    );
    await flushPromises();

    expect(wrapper.findComponent(RcStoppedStep).props("canTryAgain")).toBe(
      false,
    );
  });

  it("offers no local stop in a browser, which cannot record", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    const wrapper = mountWizard(
      sessionIn("phone_check", {
        phone_checked: false,
        capture: { ...PHONE, platform: "desktop" },
      }),
    );
    await flushPromises();

    expect(
      wrapper.findComponent(RcPhoneCheckStep).props("canStopCapture"),
    ).toBe(false);
  });

  it("stops the desktop app's recording of the session Stop cancelled", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue([]);
    const wrapper = mountWizard(
      sessionIn("spot_done", { capture: DESKTOP, spots: [] }),
    );
    await flushPromises();

    wrapper.findComponent(RcMeasureStep).vm.$emit("stop");
    await flushPromises();

    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
  });

  it("stops the desktop app's recording when leaving cancels the measurement", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue([]);
    const wrapper = mountWizard(sessionIn("spot_done", { capture: DESKTOP }));
    await flushPromises();

    wrapper.vm.confirmLeave(vi.fn());
    await confirmations.mock.calls[0][0].onConfirm();
    await flushPromises();

    expect(companion.stopCompanionCapture).toHaveBeenCalledWith("session-1");
  });

  it("closes once the result is saved, and stays when the server refused it", async () => {
    recordHere();
    companion.listCompanionAudioInputs.mockResolvedValue([]);
    const wrapper = mountWizard(
      sessionIn("result", { result: roomCorrectionResult() }),
    );
    const save = () =>
      wrapper.findComponent(RcResultFlow).props("save")("parametric", null);

    await save();
    expect(wrapper.emitted("close")).toBeUndefined();

    state.saves = true;
    await save();
    expect(wrapper.emitted("close")).toHaveLength(1);
    expect(companion.stopCompanionCapture).toHaveBeenCalled();
  });

  it("keeps a result that came while it asked to stop measuring", async () => {
    const wrapper = mountWizard(sessionIn("computing"));
    const leave = vi.fn();
    wrapper.vm.confirmLeave(leave);

    state.live.value = sessionIn("result", { result: roomCorrectionResult() });
    await confirmations.mock.calls[0][0].onConfirm();
    await flushPromises();

    expect(state.cancel).not.toHaveBeenCalled();
    expect(leave).not.toHaveBeenCalled();
    expect(wrapper.findComponent(RcResultFlow).exists()).toBe(true);
  });

  it("asks before Cancel drops the kept spots after the microphone was lost", async () => {
    const wrapper = mountWizard(sessionIn("waiting_for_mic"));

    wrapper.findComponent(RcMicStep).vm.$emit("cancel");
    await flushPromises();

    expect(state.cancel).not.toHaveBeenCalled();
    expect(confirmations).toHaveBeenCalledOnce();
  });

  it("takes the focus to the new step when the old one had it", async () => {
    const wrapper = mountWizard(sessionIn("ready", { capture: PHONE }));
    document.body.append(wrapper.element);

    state.live.value = sessionIn("result", { result: roomCorrectionResult() });
    await flushPromises();
    expect(document.activeElement).toBe(wrapper.element);

    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    state.live.value = sessionIn("applied");
    await flushPromises();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("takes a focus lost to a new state of the same step, and leaves any other", async () => {
    const wrapper = mountWizard(
      sessionIn("ready", { capture: PHONE, phone_checked: false }),
    );
    document.body.append(wrapper.element);
    expect(document.activeElement).toBe(document.body);

    state.live.value = sessionIn("level", {
      capture: PHONE,
      phone_checked: false,
    });
    await flushPromises();
    expect(document.activeElement).toBe(wrapper.element);

    const slider = document.createElement("button");
    wrapper.element.append(slider);
    slider.focus();
    state.live.value = sessionIn("ready", {
      capture: PHONE,
      phone_checked: false,
    });
    await flushPromises();
    expect(document.activeElement).toBe(slider);
  });

  it("asks before Stop drops the kept spots", async () => {
    const wrapper = mountWizard(sessionIn("spot_done", { capture: PHONE }));

    wrapper.findComponent(RcMeasureStep).vm.$emit("stop");
    await flushPromises();
    expect(state.cancel).not.toHaveBeenCalled();
    expect(confirmations.mock.calls[0][0].title).toBe(
      $t("room_correction.leave.title"),
    );

    await confirmations.mock.calls[0][0].onConfirm();
    await flushPromises();
    expect(state.cancel).toHaveBeenCalledOnce();
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("asks before Stop leaves recordings on the server, once there are any", async () => {
    const before = {
      capture: PHONE,
      recordings_kept: true,
      phone_checked: false,
      spots: [],
    };
    const wrapper = mountWizard(sessionIn("ready", before));

    state.live.value = sessionIn("phone_check", before);
    await flushPromises();
    // a new test volume clears the checks, their recordings stay
    state.live.value = sessionIn("ready", before);
    await flushPromises();
    wrapper.findComponent(RcLevelStep).vm.$emit("cancel");
    await flushPromises();

    expect(state.cancel).not.toHaveBeenCalled();
    expect(confirmations.mock.calls[0][0].message).toBe(
      `${$t("room_correction.leave.text")} Any kept recordings stay on your server for up to 7 days.`,
    );

    // the measurement ends on its own meanwhile, and its page tells it too
    state.live.value = sessionIn("cancelled", {
      ...before,
      error: "idle_closed",
    });
    await flushPromises();
    expect(wrapper.getComponent(RcStoppedStep).props("recordingsStay")).toBe(
      true,
    );
  });

  it.each([
    ["nothing was recorded", true, "ready"],
    ["the recordings are not kept", false, "phone_check"],
  ] as const)("stops without asking when %s", async (_, kept, reached) => {
    const before = {
      capture: PHONE,
      recordings_kept: kept,
      phone_checked: false,
      spots: [],
    };
    const wrapper = mountWizard(sessionIn("ready", before));
    state.live.value = sessionIn(reached, before);
    await flushPromises();
    state.live.value = sessionIn("ready", before);
    await flushPromises();

    wrapper.findComponent(RcLevelStep).vm.$emit("cancel");
    await flushPromises();

    expect(confirmations).not.toHaveBeenCalled();
    expect(state.cancel).toHaveBeenCalledOnce();
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("mentions no recordings when a measurement stopped before it recorded any", async () => {
    const wrapper = mountWizard(
      sessionIn("cancelled", {
        error: "idle_closed",
        recordings_kept: true,
        spots: [],
      }),
    );

    expect(wrapper.getComponent(RcStoppedStep).props("recordingsStay")).toBe(
      false,
    );
  });

  it("shows a correction saved on another device as saved", () => {
    const wrapper = mountWizard(sessionIn("applied", { capture: null }));

    expect(wrapper.findComponent(RcMicStep).exists()).toBe(false);
    expect(wrapper.findComponent(RcStatusPanel).props("title")).toBe(
      $t("room_correction.result.applied_title"),
    );
  });

  it("does not call an adjusted correction saved elsewhere on, as it can be off", () => {
    const wrapper = mountWizard(
      sessionIn("applied", { capture: null, profile_id: "profile-1" }),
    );

    expect(wrapper.findComponent(RcStatusPanel).props("title")).toBe(
      $t("room_correction.result.updated_title"),
    );
  });

  it("does not call a microphone it switched away from lost", async () => {
    recordHere();
    companion.listCompanionAudioInputs.mockResolvedValue([]);
    const wrapper = mountWizard(
      sessionIn("phone_check", { phone_checked: false, capture: DESKTOP }),
    );
    await flushPromises();

    wrapper.findComponent(RcPhoneCheckStep).vm.$emit("stopComputer");
    state.live.value = sessionIn("waiting_for_mic", {
      error: "capture_lost",
    });
    await nextTick();
    expect(wrapper.findComponent(Alert).exists()).toBe(false);

    state.live.value = sessionIn("ready", { capture: PHONE });
    await nextTick();
    state.live.value = sessionIn("waiting_for_mic", {
      error: "capture_lost",
    });
    await nextTick();
    expect(wrapper.findComponent(Alert).exists()).toBe(true);
  });

  it("clears the computer microphone's error once another microphone connects", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue([]);
    companion.startCompanionCapture.mockRejectedValue("busy");
    const wrapper = mountWizard(sessionIn("waiting_for_mic"));
    await flushPromises();
    wrapper.findComponent(RcMicStep).vm.$emit("useComputer", "mic-1", 0);
    await flushPromises();
    expect(wrapper.findComponent(RcMicStep).props("micError")).not.toBeNull();

    state.live.value = sessionIn("ready", { capture: PHONE });
    await nextTick();
    state.live.value = sessionIn("waiting_for_mic");
    await nextTick();

    expect(wrapper.findComponent(RcMicStep).props("micError")).toBeNull();
  });

  it("drops the result on Discard, which cancel would not", async () => {
    const wrapper = mountWizard(
      sessionIn("result", { result: roomCorrectionResult() }),
    );

    wrapper.findComponent(RcResultFlow).vm.$emit("discard");
    await flushPromises();

    expect(state.discard).toHaveBeenCalledOnce();
    expect(state.cancel).not.toHaveBeenCalled();
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it.each(["adjust", "name"])(
    "goes back to Listen on Try again after a result stopped on the %s screen",
    async (screen) => {
      const router = memoryRouter();
      await router.push({ path: "/", query: { screen } });
      const wrapper = mountWizard(sessionIn("failed"), {}, router);

      wrapper.findComponent(RcStoppedStep).vm.$emit("tryAgain");
      await flushPromises();

      expect(router.currentRoute.value.query).toEqual({});
      expect(wrapper.findComponent(RcSetupStep).exists()).toBe(true);
    },
  );

  it("puts the comparison into the bar to choose music for its speaker", async () => {
    store.activePlayerId = "kitchen";
    const wrapper = mountWizard(
      sessionIn("result", { result: roomCorrectionResult() }),
    );

    wrapper.findComponent(RcResultFlow).vm.$emit("chooseMusic", "bass_timing");

    expect(store.activePlayerId).toBe("player-1");
    expect(state.detach).toHaveBeenCalledOnce();
    expect(minimizedSession.value).toMatchObject({
      sessionId: "session-1",
      variant: "bass_timing",
    });
    expect(wrapper.emitted("minimize")).toEqual([["session-1", false]]);
    restoreSession();
  });

  it("names the session once its result shows", async () => {
    const wrapper = mountWizard(sessionIn("computing"));
    expect(wrapper.emitted("result")).toBeUndefined();

    const result = sessionIn("result", { result: roomCorrectionResult() });
    state.live.value = result;
    await nextTick();
    state.live.value = { ...result, preview: "parametric" };
    await nextTick();

    expect(wrapper.emitted("result")).toEqual([["session-1"]]);
  });

  it("keeps a session it follows from another device as followed in the bar", async () => {
    const wrapper = mountWizard(
      sessionIn("result", { result: roomCorrectionResult() }),
      { joinSessionId: "session-1" },
    );
    await flushPromises();

    wrapper.findComponent(RcResultFlow).vm.$emit("chooseMusic");

    expect(wrapper.emitted("minimize")).toEqual([["session-1", true]]);
    // its address already leads back to it
    expect(wrapper.emitted("result")).toBeUndefined();
    expect(minimizedSession.value?.joined).toBe(true);
    restoreSession();
  });

  it("treats a measurement it opened as its own once this computer records it", async () => {
    recordHere();
    const wrapper = mountWizard(null, { joinSessionId: "session-1" });
    await flushPromises();
    state.live.value = sessionIn("computing", { capture: DESKTOP });
    await nextTick();
    state.live.value = sessionIn("result", {
      capture: { ...DESKTOP, connected: false },
      result: roomCorrectionResult(),
    });
    await nextTick();

    expect(wrapper.emitted("result")).toEqual([["session-1"]]);
    expect(state.isDetached()).toBe(false);

    wrapper.findComponent(RcResultFlow).vm.$emit("chooseMusic");
    expect(wrapper.emitted("minimize")).toEqual([["session-1", false]]);
    expect(minimizedSession.value?.joined).toBe(false);
    restoreSession();
  });

  it("follows a measurement again once a phone took it over from this computer", async () => {
    recordHere();
    mountWizard(null, { joinSessionId: "session-1" });
    await flushPromises();
    state.live.value = sessionIn("measuring", { capture: DESKTOP });
    expect(state.isDetached()).toBe(false);

    state.live.value = sessionIn("measuring", { capture: PHONE });
    expect(state.isDetached()).toBe(true);
  });

  it("takes a session it opens out of the bar", async () => {
    const comparing = sessionIn("result", { result: roomCorrectionResult() });
    minimizeSession(comparing, "bass_timing");

    const wrapper = mountWizard(comparing, { resumeSessionId: "session-1" });
    await flushPromises();

    expect(minimizedSession.value).toBeNull();
    expect(wrapper.findComponent(RcResultFlow).props("pickedVariant")).toBe(
      "bass_timing",
    );
  });

  it("keeps the bar when the result cannot open, until the server says it is gone", async () => {
    state.resumeFails = true;
    client.get.mockRejectedValue(new Error("Disconnected"));
    minimizeSession(sessionIn("result", { result: roomCorrectionResult() }));

    const wrapper = mountWizard(null, { resumeSessionId: "session-1" });
    await flushPromises();
    expect(wrapper.emitted("close")).toHaveLength(1);
    expect(minimizedSession.value?.sessionId).toBe("session-1");

    client.get.mockRejectedValue(
      new ApiCommandError("Unknown session", 0, undefined, {
        code: "unknown_session",
      }),
    );
    mountWizard(null, { resumeSessionId: "session-1" });
    await flushPromises();
    expect(minimizedSession.value).toBeNull();
  });

  it("opens a result again in a browser, which leaves on Try again once it failed", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    const wrapper = mountWizard(
      sessionIn("result", { result: roomCorrectionResult() }),
      { resumeSessionId: "session-1" },
    );
    await flushPromises();
    expect(wrapper.findComponent(RcResultFlow).exists()).toBe(true);

    state.live.value = sessionIn("failed");
    await nextTick();
    expect(wrapper.emitted("close")).toBeUndefined();
    wrapper.findComponent(RcStoppedStep).vm.$emit("tryAgain");
    await flushPromises();

    expect(wrapper.findComponent(RcSetupStep).exists()).toBe(false);
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("measures anew on Try again after a session it opened failed", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue([]);
    const wrapper = mountWizard(
      sessionIn("failed", { error: "analysis_failed" }),
      { resumeSessionId: "session-1" },
    );
    await flushPromises();

    const stopped = wrapper.findComponent(RcStoppedStep);
    expect(stopped.props("canTryAgain")).toBe(true);
    stopped.vm.$emit("tryAgain");
    await flushPromises();

    expect(wrapper.findComponent(RcSetupStep).exists()).toBe(true);
  });

  it("says in place why a saved correction did not open, instead of measuring anew", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    state.refusal = "This speaker is being measured right now.";
    state.edit.mockResolvedValue(false);
    const wrapper = mountWizard(null, { editProfileId: "profile-1" });
    await flushPromises();

    expect(wrapper.text()).toContain(state.refusal);
    expect(wrapper.findComponent(RcSetupStep).exists()).toBe(false);
    expect(wrapper.emitted("close")).toBeUndefined();
  });

  it("adjusts a saved correction in a browser, and names the edit session it opened", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    state.edit.mockImplementation(async () => {
      state.live.value = sessionIn("result", {
        session_id: "session-7",
        result: roomCorrectionResult(),
      });
      return true;
    });
    const wrapper = mountWizard(null, { editProfileId: "profile-1" });
    await flushPromises();

    expect(wrapper.findComponent(RcResultFlow).exists()).toBe(true);
    expect(wrapper.emitted("close")).toBeUndefined();
    expect(wrapper.emitted("result")).toEqual([["session-7"]]);
  });

  it("opens the edit session again after a reload, keeping its changes", async () => {
    mountWizard(sessionIn("result", { result: roomCorrectionResult() }), {
      editProfileId: "profile-1",
      resumeSessionId: "session-1",
    });
    await flushPromises();

    expect(state.resume).toHaveBeenCalledWith("session-1");
    expect(state.edit).not.toHaveBeenCalled();
  });

  it("opens the profile again on Try again after its edit session closed", async () => {
    companion.listCompanionAudioInputs.mockResolvedValue(null);
    const wrapper = mountWizard(
      sessionIn("cancelled", { error: "idle_closed", profile_id: "profile-1" }),
      { editProfileId: "profile-1", resumeSessionId: "session-1" },
    );
    await flushPromises();

    wrapper.findComponent(RcStoppedStep).vm.$emit("tryAgain");
    await flushPromises();

    expect(state.edit).toHaveBeenCalledWith("profile-1");
    expect(wrapper.emitted("close")).toBeUndefined();
  });

  it("opens the profile again when the edit session of a reload is gone", async () => {
    state.resumeFails = true;
    state.edit.mockResolvedValue(false);
    const wrapper = mountWizard(null, {
      editProfileId: "profile-1",
      resumeSessionId: "session-1",
    });
    await flushPromises();

    expect(state.edit).toHaveBeenCalledWith("profile-1");
    expect(wrapper.emitted("close")).toBeUndefined();
  });

  it("gives a microphone picked here the calibration last used with it, a phone none", async () => {
    localStorage.setItem(
      `room_correction_calibration:${DESKTOP.model}`,
      "cal-1",
    );
    client.listCalibrations.mockResolvedValue([
      { calibration_id: "cal-1", name: "mic.txt" },
    ]);
    const wrapper = mountWizard(sessionIn("waiting_for_mic"));

    state.live.value = sessionIn("level", { capture: PHONE });
    await flushPromises();
    expect(client.setCalibration).not.toHaveBeenCalled();

    state.live.value = sessionIn("waiting_for_mic");
    await flushPromises();
    wrapper.findComponent(RcMicStep).vm.$emit("useComputer", "a", 0);
    state.live.value = sessionIn("level", { capture: DESKTOP });
    await flushPromises();
    expect(client.setCalibration).toHaveBeenCalledWith("session-1", "cal-1");
  });

  it("asks before it replaces the player's running session", async () => {
    state.start.mockResolvedValueOnce("session-0").mockResolvedValueOnce(null);
    client.get.mockRejectedValue(new Error("Disconnected"));
    const wrapper = mountWizard(null);
    const options = { mode: "room", mono: true, keepRecordings: true } as const;

    wrapper.findComponent(RcSetupStep).vm.$emit("start", options);
    await flushPromises();
    expect(confirmations).toHaveBeenCalledOnce();
    expect(confirmations.mock.calls[0][0].message).toBe(
      $t("room_correction.running.replace_text"),
    );
    await confirmations.mock.calls[0][0].onConfirm();

    expect(state.start.mock.calls).toEqual([
      [options, false],
      [options, true],
    ]);
  });

  it("says that a new measurement discards the player's unsaved result", async () => {
    state.start.mockResolvedValueOnce("session-0");
    client.get.mockResolvedValue(
      sessionIn("result", { result: roomCorrectionResult() }),
    );
    const wrapper = mountWizard(null);

    wrapper
      .findComponent(RcSetupStep)
      .vm.$emit("start", { mode: "room", mono: true });
    await flushPromises();

    expect(client.get).toHaveBeenCalledWith("session-0");
    expect(confirmations.mock.calls[0][0].message).toBe(
      $t("room_correction.unsaved.replace_text"),
    );
  });
});
