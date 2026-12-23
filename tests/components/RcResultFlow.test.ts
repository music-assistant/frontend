import RcResultFlow from "@/components/room-correction/RcResultFlow.vue";
import RcSaveStep from "@/components/room-correction/RcSaveStep.vue";
import type { RoomCorrectionVariant } from "@/composables/room-correction/types";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import {
  roomCorrectionResult,
  roomCorrectionSession,
} from "../fixtures/roomCorrection";

enableAutoUnmount(afterEach);

const shown = ref<RoomCorrectionVariant>("parametric");
const ResultStep = defineComponent({
  name: "RcResultStep",
  emits: ["save"],
  setup(_, { expose }) {
    expose({ variant: shown });
    return () => null;
  },
});

async function mountFlow(save = vi.fn(async () => {})) {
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
        ...roomCorrectionSession({ state: "result" }),
        result: roomCorrectionResult(),
      },
      playerName: "Living room",
      run: vi.fn(),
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
});
