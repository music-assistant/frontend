import AdjustPlayerSound from "@/views/settings/AdjustPlayerSound.vue";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import { createRouter, createWebHashHistory } from "vue-router";

vi.mock("@/plugins/api", () => ({ api: { players: {} } }));

const confirmLeave = vi.fn<(leave: () => void) => boolean>();

const Wizard = defineComponent({
  name: "RoomCorrectionWizard",
  emits: ["close"],
  setup(_, { expose }) {
    expose({ confirmLeave });
    return () => null;
  },
});

const PAGE = { render: () => null };

afterEach(() => {
  confirmLeave.mockReset();
  window.history.replaceState(null, "", "/");
});

// the page reads the entry before it from the browser's history state
async function openFrom(path: string) {
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: "/", component: PAGE },
      {
        path: "/room/:playerId",
        name: "playerroomcorrection",
        component: PAGE,
      },
      {
        path: "/adjust/:playerId",
        name: "adjustplayersound",
        component: AdjustPlayerSound,
        props: true,
      },
    ],
  });
  await router.push(path);
  await router.push("/adjust/player-1");
  const wrapper = mount(
    { template: "<router-view />" },
    {
      global: { plugins: [router], stubs: { RoomCorrectionWizard: Wizard } },
    },
  );
  await flushPromises();
  return { router, wizard: wrapper.findComponent(Wizard) };
}

describe("AdjustPlayerSound", () => {
  it("stays until the wizard lets go, then opens the page the user wanted", async () => {
    confirmLeave.mockReturnValue(false);
    const { router } = await openFrom("/room/player-1");

    await router.push("/");
    expect(router.currentRoute.value.name).toBe("adjustplayersound");

    confirmLeave.mockReturnValue(true);
    confirmLeave.mock.calls[0][0]();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/");
  });

  it("closes to the room correction page, also when it was opened from elsewhere", async () => {
    confirmLeave.mockReturnValue(true);
    const { router, wizard } = await openFrom("/");

    wizard.vm.$emit("close");
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe("/room/player-1");
  });
});
