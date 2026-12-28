import type { BlindBlock } from "@/composables/room-correction/types";
import { useBlindCompare } from "@/composables/room-correction/useBlindCompare";
import api, { ConnectionState } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { withSetup } from "./withSetup";

const { client, events, toastError } = vi.hoisted(() => {
  const events: ((blind: BlindBlock | null) => void)[] = [];
  return {
    events,
    toastError: vi.fn(),
    client: {
      blindGet: vi.fn(),
      blindStart: vi.fn(),
      blindPlay: vi.fn(),
      blindAnswer: vi.fn(),
      blindStop: vi.fn(),
      subscribeBlind: vi.fn(
        (_: string, callback: (blind: BlindBlock | null) => void) => {
          events.push(callback);
          return () => {};
        },
      ),
    },
  };
});

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

const BLOCK: BlindBlock = {
  trial_index: 0,
  block_size: 9,
  playing_label: "1",
  switching: false,
  min_listen_s: 5,
  can_answer: false,
  done: false,
  result: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  events.length = 0;
});

async function mountBlind(block: BlindBlock | null) {
  client.blindGet.mockResolvedValue(block);
  const mounted = withSetup(() => useBlindCompare(() => "session-1"));
  await flushPromises();
  return mounted;
}

describe("useBlindCompare", () => {
  it("notes that the server ended a block that was still running", async () => {
    const { result, wrapper } = await mountBlind(BLOCK);

    events.at(-1)!(null);

    expect(result.blind.value).toBeNull();
    expect(result.dropped.value).toBe(true);
    wrapper.unmount();
  });

  it("takes a block that ends after its result for no drop", async () => {
    const done = {
      ...BLOCK,
      trial_index: 9,
      playing_label: null,
      done: true,
      result: {} as BlindBlock["result"],
    };
    const { result, wrapper } = await mountBlind(done);

    events.at(-1)!(null);

    expect(result.dropped.value).toBe(false);
    wrapper.unmount();
  });

  it("keeps a drop that arrives before the first read answers", async () => {
    let answer!: (block: BlindBlock) => void;
    client.blindGet.mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    const { result, wrapper } = withSetup(() =>
      useBlindCompare(() => "session-1"),
    );

    events.at(-1)!(null);
    answer(BLOCK);
    await flushPromises();

    expect(result.blind.value).toBeNull();
    wrapper.unmount();
  });

  it("keeps a drop over the answer of the step that the server dropped", async () => {
    const { result, wrapper } = await mountBlind(BLOCK);
    client.blindPlay.mockImplementation(async () => {
      events.at(-1)!(null);
      return { ...BLOCK, playing_label: "2" };
    });

    await result.act({ kind: "play", label: "2" });

    expect(result.blind.value).toBeNull();
    expect(result.dropped.value).toBe(true);
    wrapper.unmount();
  });

  it("says in the client's words why a step was refused", async () => {
    const { result, wrapper } = await mountBlind(BLOCK);
    client.blindPlay.mockImplementation(async () => {
      // the refusal ends the block, and its event comes ahead of the reply
      events.at(-1)!(null);
      throw new ApiCommandError("restart", 12, undefined, {
        code: "restarting_player",
      });
    });

    expect(await result.act({ kind: "play", label: "2" })).toBe(false);
    expect(toastError).toHaveBeenCalledWith(
      "This speaker pauses the music at every switch, so it cannot compare blindly.",
    );
    expect(result.dropped.value).toBe(false);
    wrapper.unmount();
  });

  it("reads the block again after a reconnect", async () => {
    const before = api.state.value;
    onTestFinished(() => {
      api.state.value = before;
    });
    const { result, wrapper } = await mountBlind(BLOCK);
    client.blindGet.mockResolvedValue({ ...BLOCK, can_answer: true });

    api.state.value = ConnectionState.RECONNECTING;
    await flushPromises();
    api.state.value = ConnectionState.INITIALIZED;
    await flushPromises();

    expect(result.blind.value?.can_answer).toBe(true);
    wrapper.unmount();
  });

  it("notes a block that ended while the connection was down", async () => {
    const before = api.state.value;
    onTestFinished(() => {
      api.state.value = before;
    });
    const { result, wrapper } = await mountBlind(BLOCK);
    client.blindGet.mockResolvedValue(null);

    api.state.value = ConnectionState.RECONNECTING;
    await flushPromises();
    api.state.value = ConnectionState.INITIALIZED;
    await flushPromises();

    expect(result.blind.value).toBeNull();
    expect(result.dropped.value).toBe(true);
    wrapper.unmount();
  });

  it("offers a comparison although the first read failed", async () => {
    client.blindGet.mockRejectedValue(new Error("offline"));
    const { result, wrapper } = withSetup(() =>
      useBlindCompare(() => "session-1"),
    );
    expect(result.loaded.value).toBe(false);

    await flushPromises();

    expect(result.loaded.value).toBe(true);
    wrapper.unmount();
  });
});
