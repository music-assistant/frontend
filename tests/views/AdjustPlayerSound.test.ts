import {
  minimizeSession,
  restoreSession,
} from "@/composables/room-correction/useMinimizedSession";
import AdjustPlayerSound from "@/views/settings/AdjustPlayerSound.vue";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import { createRouter, createWebHashHistory, type Router } from "vue-router";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

vi.mock("@/plugins/api", async () => {
  const { ref } = await import("vue");
  const { ConnectionState } =
    await vi.importActual<typeof import("@/plugins/api")>("@/plugins/api");
  return {
    api: { players: {}, state: ref(ConnectionState.INITIALIZED) },
    ConnectionState,
  };
});
vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: { subscribe: vi.fn(() => () => {}) },
}));

const confirmLeave = vi.fn<(leave: () => void) => boolean>();

const Wizard = defineComponent({
  name: "RoomCorrectionWizard",
  emits: ["close", "minimize", "result"],
  setup(_, { expose }) {
    expose({ confirmLeave });
    return () => null;
  },
});

const PAGE = { render: () => null };

afterEach(() => {
  confirmLeave.mockReset();
  restoreSession();
  window.history.replaceState(null, "", "/");
});

// the page reads the entry before it from the browser's history state
async function openFrom(path: string, pages = ["/adjust/player-1"]) {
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
  for (const page of pages) await router.push(page);
  const wrapper = mount(
    { template: "<router-view />" },
    {
      global: { plugins: [router], stubs: { RoomCorrectionWizard: Wizard } },
    },
  );
  await flushPromises();
  return { router, wizard: wrapper.findComponent(Wizard) };
}

// going back in the browser history takes a moment
const settle = (router: Router, path: string) =>
  vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(path));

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

  it("leaves through the open screens to the page it was opened from", async () => {
    confirmLeave.mockReturnValue(false);
    const { router } = await openFrom("/room/player-1");
    await router.push({ query: { screen: "adjust" } });
    await router.push({ query: { screen: "name" } });
    const entry = router.options.history.state.position as number;
    await router.push("/room/player-1");

    confirmLeave.mockReturnValue(true);
    confirmLeave.mock.calls[0][0]();
    await settle(router, "/room/player-1");

    expect(router.options.history.state.position).toBe(entry - 3);
  });

  it("closes to the room correction page, also when it was opened from elsewhere", async () => {
    confirmLeave.mockReturnValue(true);
    const { router, wizard } = await openFrom("/");

    wizard.vm.$emit("close");
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe("/room/player-1");
  });

  it("closes through the open screens, leaving none of them behind", async () => {
    confirmLeave.mockReturnValue(true);
    const { router, wizard } = await openFrom("/room/player-1");
    await router.push({ query: { screen: "adjust" } });
    await router.push({ query: { screen: "name" } });
    const entry = router.options.history.state.position as number;

    wizard.vm.$emit("close");
    await settle(router, "/room/player-1");

    expect(router.options.history.state.position).toBe(entry - 3);
  });

  it("opens the collapsed result again on the way back from choosing music", async () => {
    confirmLeave.mockReturnValue(true);
    const { router, wizard } = await openFrom("/room/player-1");
    await router.push({ query: { screen: "adjust" } });

    wizard.vm.$emit("minimize", "session-1");
    await settle(router, "/");

    router.back();
    await settle(router, "/adjust/player-1?resume=session-1");
    expect(router.options.history.state.back).toBe("/room/player-1");
  });

  it("keeps a result in the address, so a reload opens it again", async () => {
    confirmLeave.mockReturnValue(true);
    const { router, wizard } = await openFrom("/room/player-1");
    const entry = router.options.history.state.position;

    wizard.vm.$emit("result", "session-1");
    await settle(router, "/adjust/player-1?resume=session-1");
    expect(router.options.history.state.position).toBe(entry);

    wizard.vm.$emit("close");
    await settle(router, "/room/player-1");
  });

  it("drops another device's session it followed before for its own result", async () => {
    const { router, wizard } = await openFrom("/", [
      "/adjust/player-1?session=session-1",
    ]);

    wizard.vm.$emit("result", "session-2");
    await flushPromises();

    expect(router.currentRoute.value.query).toEqual({ resume: "session-2" });
  });

  it("opens on Listen after a reload on a screen of the result", async () => {
    const { router } = await openFrom("/room/player-1", [
      "/adjust/player-1",
      "/adjust/player-1?screen=adjust",
      "/adjust/player-1?screen=name",
    ]);

    await settle(router, "/adjust/player-1");

    expect(router.options.history.state.back).toBe("/room/player-1");
  });

  it("puts the edit session in the address, so a reload opens it again", async () => {
    const { router, wizard } = await openFrom("/", [
      "/adjust/player-1?edit=profile-1",
    ]);

    wizard.vm.$emit("result", "session-7");
    await flushPromises();

    expect(router.currentRoute.value.query).toEqual({
      edit: "profile-1",
      resume: "session-7",
    });
  });

  it("keeps the adjusted profile when minimizing, so back opens it after the session is gone", async () => {
    confirmLeave.mockReturnValue(true);
    const { router, wizard } = await openFrom("/", [
      "/adjust/player-1?edit=profile-1&resume=session-7",
    ]);

    minimizeSession(
      roomCorrectionSession({
        session_id: "session-7",
        player_id: "player-1",
        profile_id: "profile-1",
      }),
    );
    wizard.vm.$emit("minimize", "session-7", false);
    await flushPromises();
    router.back();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query).toEqual({
        resume: "session-7",
        edit: "profile-1",
      }),
    );
  });
});
