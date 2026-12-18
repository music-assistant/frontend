/**
 * EQ bars render loop lifecycle: the pause wind-down stops the rAF loop, and
 * resuming playback must restart it or the bars stay invisible until the
 * view remounts. Also covers relay connection following the viewed player
 * and teardown on unmount.
 */
import {
  useEqBarsRenderer,
  type EqBarsRendererOptions,
} from "@/composables/visualizer/useEqBarsRenderer";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick, ref } from "vue";

const relayInstances = vi.hoisted(
  () =>
    [] as {
      callbacks: {
        onState?: (state: string) => void;
        onStreamStart?: (info: unknown) => void;
      };
      playerId: string;
      connect: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
      currentLevels: ReturnType<typeof vi.fn>;
    }[],
);

vi.mock("@/plugins/eqbars-relay", () => ({
  EqBarsRelayClient: class {
    connect = vi.fn();
    close = vi.fn();
    currentLevels = vi.fn(() => null);
    constructor(
      public callbacks: object,
      public playerId: string,
    ) {
      relayInstances.push(this as unknown as (typeof relayInstances)[number]);
    }
  },
}));

// Manual requestAnimationFrame driver: each runFrame fires the callbacks
// scheduled so far with the given timestamp; cancelAnimationFrame removes.
let rafSeq = 0;
const rafPending = new Map<number, FrameRequestCallback>();
const runFrame = (nowMs: number) => {
  const callbacks = [...rafPending.values()];
  rafPending.clear();
  for (const callback of callbacks) callback(nowMs);
};
const scheduledFrames = () => rafPending.size;

function fakeCanvas() {
  const canvas = document.createElement("canvas");
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
    width: 400,
    height: 200,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 400,
    bottom: 200,
    toJSON: () => ({}),
  });
  const ctx = {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillStyle: "",
  };
  vi.spyOn(canvas, "getContext").mockReturnValue(
    ctx as unknown as RenderingContext,
  );
  return { canvas, ctx };
}

interface MountArgs {
  playerId?: string;
  paused?: boolean;
  covered?: boolean;
}

function mountRenderer(args: MountArgs = {}) {
  const canvas = ref<HTMLCanvasElement>();
  const playerId = ref(args.playerId ?? "kitchen");
  const paused = ref(args.paused ?? false);
  const covered = ref(args.covered ?? false);
  const fake = fakeCanvas();
  let renderer: ReturnType<typeof useEqBarsRenderer> | undefined;
  const Host = defineComponent({
    setup() {
      const options: EqBarsRendererOptions = {
        canvas,
        playerId: () => playerId.value,
        covered: () => covered.value,
        paused: () => paused.value,
      };
      renderer = useEqBarsRenderer(options);
      return () => null;
    },
  });
  const wrapper = mount(Host);
  canvas.value = fake.canvas;
  return { wrapper, canvas, playerId, paused, covered, fake, renderer };
}

enableAutoUnmount(afterEach);

describe("useEqBarsRenderer", () => {
  beforeEach(() => {
    relayInstances.length = 0;
    rafPending.clear();
    rafSeq = 0;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      const id = ++rafSeq;
      rafPending.set(id, cb);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => {
      rafPending.delete(id);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("connects a relay for the resolved player and starts the loop", async () => {
    mountRenderer();
    await nextTick();
    expect(relayInstances).toHaveLength(1);
    expect(relayInstances[0].playerId).toBe("kitchen");
    expect(relayInstances[0].connect).toHaveBeenCalled();
    expect(scheduledFrames()).toBe(1);
  });

  it("restarts the loop when playback resumes after the wind-down", async () => {
    const { paused, fake, renderer } = mountRenderer();
    await nextTick();
    expect(scheduledFrames()).toBe(1);

    // pause: the wind-down runs its course, then the loop suspends — the
    // tick that completes the wind-down leaves one dead callback behind,
    // which returns early without scheduling another
    paused.value = true;
    await nextTick();
    runFrame(1000);
    runFrame(2000);
    runFrame(3000);
    runFrame(3100);
    expect(scheduledFrames()).toBe(0);
    expect(renderer!.faded.value).toBe(true);

    // resume: without the restart the loop stays dead until remount
    paused.value = false;
    await nextTick();
    expect(scheduledFrames()).toBe(1);
    runFrame(4000);
    expect(renderer!.faded.value).toBe(false);
    expect(fake.ctx.fillRect).toHaveBeenCalled();
    expect(scheduledFrames()).toBe(1);
  });

  it("keeps the loop suspended on resume when there is no relay", async () => {
    const { playerId, paused } = mountRenderer({ playerId: "" });
    await nextTick();
    expect(relayInstances).toHaveLength(0);
    paused.value = false;
    await nextTick();
    expect(scheduledFrames()).toBe(0);
    playerId.value = "kitchen";
    await nextTick();
    expect(relayInstances).toHaveLength(1);
  });

  it("closes the relay and stops the loop when the view unmounts", async () => {
    const { wrapper } = mountRenderer();
    await nextTick();
    const relay = relayInstances[0];
    wrapper.unmount();
    expect(relay.close).toHaveBeenCalled();
    expect(scheduledFrames()).toBe(0);
  });

  it("reconnects when the viewed player changes", async () => {
    const { playerId } = mountRenderer();
    await nextTick();
    playerId.value = "patio";
    await nextTick();
    expect(relayInstances).toHaveLength(2);
    expect(relayInstances[1].playerId).toBe("patio");
    expect(relayInstances[0].close).toHaveBeenCalled();
  });

  it("reflects the relay state and stream info", async () => {
    const { renderer } = mountRenderer();
    await nextTick();
    const relay = relayInstances[0];
    relay.callbacks.onState?.("streaming");
    expect(renderer!.streaming.value).toBe(true);
    relay.callbacks.onStreamStart?.({ bands: 8, minFreq: 30, maxFreq: 16000 });
    relay.currentLevels.mockReturnValue([0.5, 0.5]);
    runFrame(1000);
    runFrame(1100);
    expect(renderer!.streaming.value).toBe(true);
  });
});
