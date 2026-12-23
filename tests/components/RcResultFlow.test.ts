import RcResultFlow from "@/components/room-correction/RcResultFlow.vue";
import RcSaveStep from "@/components/room-correction/RcSaveStep.vue";
import type {
  RoomCorrectionSession,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

enableAutoUnmount(afterEach);

const shown = ref<RoomCorrectionVariant>("parametric");
const ResultStep = defineComponent({
  name: "RcResultStep",
  emits: ["save", "design"],
  setup(_, { expose }) {
    expose({ variant: shown });
    return () => h("div", h("button", "Save"));
  },
});

async function mountFlow(
  save = vi.fn(async () => {}),
  session: Partial<RoomCorrectionSession> = {},
  run: SessionRun = vi.fn(),
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { render: () => null } },
      { path: "/adjust", component: { render: () => null } },
    ],
  });
  await router.push("/");
  await router.push("/adjust");
  const wrapper = mount(RcResultFlow, {
    props: {
      session: {
        ...roomCorrectionSession({ state: "result", ...session }),
        result: roomCorrectionResult(),
      },
      playerName: "Living room",
      run,
      save,
      busy: false,
    },
    attachTo: document.body,
    global: {
      plugins: [i18n, router],
      stubs: { RcResultStep: ResultStep },
    },
  });
  const openName = async () => {
    wrapper.findComponent(ResultStep).vm.$emit("save");
    await flushPromises();
  };
  return { wrapper, router, save, openName };
}

describe("RcResultFlow", () => {
  it("saves the version shown when the name is confirmed, also after another device switched", async () => {
    const { wrapper, save, openName } = await mountFlow();

    await openName();
    expect(document.activeElement).toBe(wrapper.element);
    shown.value = "detailed";
    wrapper.findComponent(RcSaveStep).vm.$emit("save", "Evening");
    await flushPromises();

    expect(save).toHaveBeenCalledWith("detailed", "Evening");
  });

  it("saves only once the new sound is designed", async () => {
    let designed!: (done: boolean) => void;
    const { wrapper, openName } = await mountFlow(
      undefined,
      {},
      () => new Promise((resolve) => (designed = resolve)),
    );
    wrapper.findComponent(ResultStep).vm.$emit("design", { bass_db: 3 });
    await openName();
    expect(wrapper.findComponent(RcSaveStep).props("busy")).toBe(true);

    designed(true);
    await flushPromises();
    expect(wrapper.findComponent(RcSaveStep).props("busy")).toBe(false);
  });

  it("leaves the name step with browser back and keeps what was typed", async () => {
    const { wrapper, router, openName } = await mountFlow();
    await openName();
    await wrapper.get("input").setValue("Evening");

    router.back();
    await flushPromises();
    expect(wrapper.findComponent(RcSaveStep).exists()).toBe(false);
    expect(router.currentRoute.value.fullPath).toBe("/adjust");

    await openName();
    expect(wrapper.get("input").element.value).toBe("Evening");
  });

  it("takes no taps on the comparison while an adjusted correction saves", async () => {
    let finish!: () => void;
    const save = vi.fn(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    const { wrapper } = await mountFlow(save, { profile_id: "profile-1" });
    const step = () => wrapper.findComponent(ResultStep).element as HTMLElement;

    wrapper.findComponent(ResultStep).vm.$emit("save");
    await nextTick();
    expect(step().inert).toBe(true);

    finish();
    await flushPromises();
    expect(step().inert).toBe(false);
  });

  it.each([
    ["the button that saved", "button"],
    ["the step when no button had it", null],
  ])(
    "gives the keyboard focus back after a failed save to %s",
    async (_, el) => {
      let fail!: () => void;
      const save = vi.fn(
        () => new Promise<void>((resolve) => (fail = resolve)),
      );
      const { wrapper } = await mountFlow(save, { profile_id: "profile-1" });
      const button = wrapper.get("button").element;
      if (el) button.focus();

      wrapper.findComponent(ResultStep).vm.$emit("save");
      await nextTick();
      // the browser takes the focus from what is inert
      button.blur();
      expect(document.activeElement).toBe(document.body);
      fail();
      await flushPromises();

      expect(document.activeElement).toBe(el ? button : wrapper.element);
    },
  );
});
