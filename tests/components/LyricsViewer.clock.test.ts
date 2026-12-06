import {
  PlaybackState,
  type Player,
  type PlayerQueue,
} from "@/plugins/api/interfaces";
import { mount, type VueWrapper } from "@vue/test-utils";
import { nextTick, reactive } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { player } from "../fixtures/player";
import { playerQueue } from "../fixtures/playerQueue";

const { apiMock, serverNowMock } = vi.hoisted(() => ({
  apiMock: {
    queues: {} as Record<string, PlayerQueue>,
    queueElapsedTime: {} as Record<
      string,
      { elapsed_time?: number; elapsed_time_last_updated?: number }
    >,
  },
  serverNowMock: vi.fn<() => number>(),
}));

vi.mock("@/plugins/api", () => ({
  default: apiMock,
}));

vi.mock("@/composables/useServerTime", () => ({
  serverNow: serverNowMock,
}));

const storeMock = reactive({
  activePlayerQueue: undefined as PlayerQueue | undefined,
  activePlayer: undefined as Player | undefined,
});

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

const NOW = 1_700_000_000;
let pendingFrames: Map<number, FrameRequestCallback>;
let nextRafId: number;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  pendingFrames = new Map();
  nextRafId = 0;
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn((callback: FrameRequestCallback) => {
      const id = ++nextRafId;
      pendingFrames.set(id, callback);
      return id;
    }),
  );
  vi.stubGlobal(
    "cancelAnimationFrame",
    vi.fn((id: number) => {
      pendingFrames.delete(id);
    }),
  );
  const queue = playerQueue({
    queue_id: "q1",
    state: PlaybackState.PLAYING,
    active: true,
  });
  storeMock.activePlayerQueue = queue;
  apiMock.queues = { q1: queue };
  apiMock.queueElapsedTime = {
    q1: { elapsed_time: 10, elapsed_time_last_updated: NOW },
  };
  storeMock.activePlayer = player({
    player_id: "p1",
    active_source: "q1",
    playback_state: PlaybackState.PLAYING,
    supported_features: [],
  });
  serverNowMock.mockReset();
  serverNowMock.mockReturnValue(NOW);
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function mountViewer(active: boolean) {
  const { default: LyricsViewer } =
    await import("@/components/LyricsViewer.vue");
  wrapper = mount(LyricsViewer, {
    props: { active, lyrics: "[00:01.00]hello" },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        ScrollArea: { template: "<div><slot /></div>" },
        Spinner: true,
      },
    },
  });
  return wrapper;
}

describe("LyricsViewer clock", () => {
  it("stops the internal clock when the lyrics are hidden", async () => {
    const viewer = await mountViewer(true);
    await nextTick();
    expect(pendingFrames.size).toBe(1);

    await viewer.setProps({ active: false });
    await nextTick();
    expect(pendingFrames.size).toBe(0);

    await viewer.setProps({ active: true });
    await nextTick();
    expect(pendingFrames.size).toBe(1);
  });
});
