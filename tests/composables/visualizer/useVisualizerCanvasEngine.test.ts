/**
 * A covered canvas holds no engine and no relay; following the viewed player
 * must not quietly bring the relay back until the canvas is uncovered. An
 * engine start that a teardown or rebuild overtook must leave the newer state
 * alone.
 */
import { useVisualizerCanvasEngine } from "@/composables/visualizer/useVisualizerCanvasEngine";
import {
  createVisualizerEngine,
  type VisualizerEngine,
} from "@/composables/visualizer/useVisualizerEngine";
import {
  markRelayRefused,
  reportVisualizerCapability,
  type VisualizerRelayCallbacks,
} from "@/plugins/visualizer-relay";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, nextTick, ref } from "vue";

const relayInstances = vi.hoisted(
  () =>
    [] as {
      callbacks: VisualizerRelayCallbacks;
      connect: () => void;
      close: () => void;
    }[],
);

vi.mock("@/plugins/visualizer-relay", () => ({
  VisualizerRelayClient: class {
    connect = vi.fn();
    close = vi.fn();
    currentFrame = vi.fn(() => null);
    constructor(public callbacks: VisualizerRelayCallbacks) {
      relayInstances.push(this);
    }
  },
  markRelayRefused: vi.fn(),
  reportVisualizerCapability: vi.fn(),
}));

vi.mock("@/composables/visualizer/useVisualizerEngine", () => ({
  createVisualizerEngine: vi.fn(async () => ({
    destroy: vi.fn(),
    setPaused: vi.fn(),
    renderer: "test",
  })),
}));

vi.mock("@/composables/visualizer/state", () => ({
  currentVisualizerPreset: { value: null },
}));

vi.mock("@/plugins/api", async () => {
  const { ref } = await import("vue");
  const api = { isRemoteConnection: ref(false) };
  return { default: api, api };
});

vi.mock("@/plugins/auth", () => ({
  authManager: { isDashboardViewer: () => false },
}));

const connectCalls = () =>
  relayInstances.reduce(
    (total, relay) => total + vi.mocked(relay.connect).mock.calls.length,
    0,
  );

// A host left mounted by a failed test would still follow the shared refs.
enableAutoUnmount(afterEach);

describe("useVisualizerCanvasEngine relay", () => {
  const covered = ref(false);
  const playerId = ref("p1");

  beforeEach(() => {
    relayInstances.length = 0;
    vi.clearAllMocks();
    covered.value = false;
    playerId.value = "p1";
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  let rebuildForQuality: () => void = () => {};

  const mountHost = async (
    applyPreset: () => Promise<void> = async () => {},
  ) => {
    const Host = defineComponent({
      setup() {
        const canvas = ref(document.createElement("canvas"));
        Object.defineProperties(canvas.value, {
          clientWidth: { value: 100 },
          clientHeight: { value: 100 },
        });
        ({ rebuildForQuality } = useVisualizerCanvasEngine({
          canvas,
          playerId: () => playerId.value,
          covered: () => covered.value,
          quality: () => "medium",
          applyPreset,
          applyPalette: () => {},
          paused: () => false,
          onDownbeat: () => {},
        }));
        return () => null;
      },
    });
    mount(Host);
    await flushPromises();
  };

  it("does not reconnect the relay for a player switch while covered", async () => {
    await mountHost();
    expect(connectCalls()).toBe(1);

    covered.value = true;
    await nextTick();
    playerId.value = "p2";
    await flushPromises();
    expect(connectCalls()).toBe(1);

    covered.value = false;
    await flushPromises();
    expect(connectCalls()).toBe(2);
  });

  it("has the views drop the canvas when the server refuses the relay", async () => {
    await mountHost();
    expect(markRelayRefused).not.toHaveBeenCalled();

    relayInstances[0].callbacks.onRefused!();

    expect(markRelayRefused).toHaveBeenCalledOnce();
  });

  describe("stale engine start", () => {
    const fakeEngine = () =>
      ({
        destroy: vi.fn(),
        setPaused: vi.fn(),
        renderer: "test",
      }) as unknown as VisualizerEngine;

    // The next engine start stays pending until the returned resolver runs.
    const holdNextEngine = () => {
      let resolve!: (engine: VisualizerEngine | null) => void;
      vi.mocked(createVisualizerEngine).mockImplementationOnce(
        () => new Promise((r) => (resolve = r)),
      );
      return (engine: VisualizerEngine | null) => resolve(engine);
    };

    const reportedFailure = () =>
      vi
        .mocked(reportVisualizerCapability)
        .mock.calls.some(([kind]) => kind === "none");

    it("leaves the newer relay alone when a covered start finishes late", async () => {
      const finishFirst = holdNextEngine();
      await mountHost();

      covered.value = true;
      await nextTick();
      const finishReplacement = holdNextEngine();
      covered.value = false;
      await flushPromises();
      const newerRelay = relayInstances.at(-1)!;

      finishFirst(null);
      await flushPromises();

      expect(reportedFailure()).toBe(false);
      expect(newerRelay.close).not.toHaveBeenCalled();

      finishReplacement(null);
      await flushPromises();
      expect(reportedFailure()).toBe(true);
      expect(newerRelay.close).toHaveBeenCalledOnce();
      covered.value = true;
      await nextTick();
      covered.value = false;
      await flushPromises();
      expect(connectCalls()).toBe(3);
    });

    it("leaves the newer relay alone when a teardown lands during the preset load", async () => {
      let finishPreset!: () => void;
      const applyPreset = vi
        .fn<() => Promise<void>>()
        .mockImplementationOnce(() => new Promise((r) => (finishPreset = r)))
        .mockResolvedValue(undefined);
      await mountHost(applyPreset);

      covered.value = true;
      await nextTick();
      holdNextEngine();
      covered.value = false;
      await flushPromises();
      const newerRelay = relayInstances.at(-1)!;

      finishPreset();
      await flushPromises();

      expect(reportedFailure()).toBe(false);
      expect(newerRelay.close).not.toHaveBeenCalled();
    });

    it("does not report a failure for a start a quality rebuild overtook", async () => {
      const finishFirst = holdNextEngine();
      await mountHost();
      const relay = relayInstances.at(-1)!;

      // The rebuild's own engine is still on its way when the first lands.
      const finishReplacement = holdNextEngine();
      rebuildForQuality();
      await flushPromises();
      const stale = fakeEngine();
      finishFirst(stale);
      await flushPromises();

      expect(stale.destroy).toHaveBeenCalled();
      expect(reportedFailure()).toBe(false);
      expect(relay.close).not.toHaveBeenCalled();
      finishReplacement(fakeEngine());
      await flushPromises();
      expect(reportVisualizerCapability).toHaveBeenCalledWith(
        "butterchurn",
        "test",
      );
    });
  });
});
