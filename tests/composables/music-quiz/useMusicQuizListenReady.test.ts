import { useMusicQuizListenReady } from "@/composables/music-quiz/useMusicQuizListenReady";
import { webPlayer as player, WebPlayerMode } from "@/plugins/web_player";
import { mount } from "@vue/test-utils";
import { defineComponent, nextTick, ref, type Ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The real plugin pulls in the router, the API and auth.
vi.mock("@/plugins/web_player", async () => {
  const { reactive } = await import("vue");
  return {
    webPlayer: reactive({
      mode: "sendspin_only",
      tabMode: "disabled",
      player_id: null as string | null,
      audio_ready: false,
    }),
    WebPlayerMode: {
      DISABLED: "disabled",
      CONTROLS_ONLY: "controls_only",
      SENDSPIN_ONLY: "sendspin_only",
      SENDSPIN_WITH_CONTROLS: "sendspin_with_controls",
    },
    isPlaybackMode: (mode: string) =>
      mode === "sendspin_only" || mode === "sendspin_with_controls",
  };
});

const CONNECT_TIMEOUT_MS = 20000;

function mountReady(canListenIn: Ref<boolean>) {
  const recheck = vi.fn(() => Promise.resolve());
  let result!: ReturnType<typeof useMusicQuizListenReady>;
  const wrapper = mount(
    defineComponent({
      setup() {
        result = useMusicQuizListenReady(recheck, canListenIn);
        return () => null;
      },
    }),
  );
  return { wrapper, result, recheck };
}

describe("useMusicQuizListenReady", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.assign(player, {
      mode: WebPlayerMode.SENDSPIN_ONLY,
      tabMode: WebPlayerMode.DISABLED,
      player_id: null,
      audio_ready: false,
    });
  });

  it("waits until this tab's player connects and the server says yes", async () => {
    const canListenIn = ref(false);
    const { wrapper, result, recheck } = mountReady(canListenIn);
    expect(result.waiting.value).toBe(true);

    Object.assign(player, {
      tabMode: WebPlayerMode.SENDSPIN_ONLY,
      player_id: "web-player",
      audio_ready: true,
    });
    await nextTick();
    expect(recheck).toHaveBeenCalledOnce();
    expect(result.waiting.value).toBe(true);

    canListenIn.value = true;
    expect(result.waiting.value).toBe(false);
    wrapper.unmount();
  });

  it("stops waiting when the go-ahead never comes, until asked to wait again", async () => {
    const { wrapper, result } = mountReady(ref(false));

    vi.advanceTimersByTime(CONNECT_TIMEOUT_MS);
    expect(result.waiting.value).toBe(false);
    expect(result.gaveUp.value).toBe(true);

    result.restartWait();
    expect(result.waiting.value).toBe(true);
    expect(result.gaveUp.value).toBe(false);
    wrapper.unmount();
  });

  it("doesn't wait in a tab whose web player plays in another tab", async () => {
    Object.assign(player, {
      tabMode: WebPlayerMode.CONTROLS_ONLY,
      player_id: "web-player",
    });

    const { wrapper, result } = mountReady(ref(false));

    expect(result.waiting.value).toBe(false);
    expect(result.gaveUp.value).toBe(false);
    wrapper.unmount();
  });

  it("doesn't wait when the web player is switched off", async () => {
    player.mode = WebPlayerMode.DISABLED;

    const { wrapper, result } = mountReady(ref(false));

    expect(result.waiting.value).toBe(false);
    wrapper.unmount();
  });
});
