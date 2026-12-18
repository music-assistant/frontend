import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CreativeTonieDraft,
  CreativeTonieDraftEntry,
} from "@/plugins/api/interfaces";

const { sendCommand, subscribe } = vi.hoisted(() => ({
  sendCommand: vi.fn(),
  subscribe: vi.fn(() => vi.fn()),
}));

vi.mock("@/plugins/api", () => ({ default: { sendCommand, subscribe } }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
const { toast } = vi.hoisted(() => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));
vi.mock("vue-sonner", () => ({ toast }));

type Module = typeof import("@/composables/creative-tonie/useCreativeTonies");

function entry(key: string): CreativeTonieDraftEntry {
  return { key, title: key } as CreativeTonieDraftEntry;
}

function draftOf(
  tonie: string,
  version: number,
  keys: string[],
): CreativeTonieDraft {
  return {
    tonie,
    version,
    dirty: false,
    tempo: 1,
    max_tempo: 1.15,
    entries: keys.map(entry),
    job: null,
  };
}

/** A server whose answers the test hands out one at a time. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function load(): Promise<ReturnType<Module["useCreativeTonies"]>> {
  // the state is shared by the whole app: every test starts from a fresh module
  vi.resetModules();
  const module: Module =
    await import("@/composables/creative-tonie/useCreativeTonies");
  return module.useCreativeTonies();
}

describe("useCreativeTonies", () => {
  beforeEach(() => {
    sendCommand.mockReset();
    subscribe.mockClear();
    vi.clearAllMocks();
  });

  function tonieList(...keys: string[]) {
    return {
      active: keys[0] ?? null,
      tonies: keys.map((key) => ({ key, name: key })),
      sources: ["local"],
    };
  }

  function eventHandler(): (event: { data: unknown }) => void {
    return (subscribe.mock.calls[0] as unknown[])[1] as (event: {
      data: unknown;
    }) => void;
  }

  it("sends quick edits one after the other, each on the latest version", async () => {
    const state = await load();
    state.draft.value = draftOf("h1/t1", 1, ["a", "b", "c"]);
    const first = deferred<CreativeTonieDraft>();
    const second = deferred<CreativeTonieDraft>();
    sendCommand
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const moves = [
      state.updateDraft([entry("b"), entry("a"), entry("c")]),
      state.updateDraft([entry("b"), entry("c"), entry("a")]),
    ];
    await Promise.resolve();

    expect(sendCommand).toHaveBeenCalledTimes(1);
    expect(state.draft.value?.entries.map((e) => e.key)).toEqual([
      "b",
      "c",
      "a",
    ]);
    first.resolve(draftOf("h1/t1", 2, ["b", "a", "c"]));
    await vi.waitFor(() => expect(sendCommand).toHaveBeenCalledTimes(2));
    // the answer to the first edit does not undo the second one
    expect(state.draft.value?.entries.map((e) => e.key)).toEqual([
      "b",
      "c",
      "a",
    ]);
    expect(sendCommand.mock.calls[1][1]).toMatchObject({ version: 2 });

    second.resolve(draftOf("h1/t1", 3, ["b", "c", "a"]));
    await Promise.all(moves);
    expect(state.draft.value?.version).toBe(3);
  });

  it("shows the draft of the server when an edit is refused, and drops the queued ones", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    sendCommand
      .mockRejectedValueOnce(new Error("changed in the meantime"))
      .mockResolvedValueOnce(draftOf("h1/t1", 5, ["a", "b", "x"]));

    await Promise.all([
      state.updateDraft([entry("b"), entry("a")]),
      state.updateDraft([entry("a"), entry("b")]),
    ]);

    expect(sendCommand.mock.calls.map((call) => call[0])).toEqual([
      "creative_tonie/draft/update",
      "creative_tonie/draft",
    ]);
    expect(state.draft.value?.version).toBe(5);
  });

  it("hides the draft of the tonie left behind until the new one is there", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a"]);
    const answer = deferred<CreativeTonieDraft>();
    sendCommand.mockReturnValueOnce(answer.promise);

    const selecting = state.selectTonie("h1/t2");

    expect(state.activeKey.value).toBe("h1/t2");
    expect(state.draft.value).toBeNull();
    answer.resolve(draftOf("h1/t2", 1, ["z"]));
    await selecting;
    expect(state.draft.value?.tonie).toBe("h1/t2");
  });

  it("drops a slow answer for a tonie the user has left", async () => {
    const state = await load();
    const slow = deferred<CreativeTonieDraft>();
    sendCommand
      .mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce(draftOf("h1/t2", 1, ["z"]));

    const first = state.selectTonie("h1/t1");
    await state.selectTonie("h1/t2");
    slow.resolve(draftOf("h1/t1", 1, ["a"]));
    await first;

    expect(state.draft.value?.tonie).toBe("h1/t2");
  });

  it("saves only once the queued edits are in, and takes no edits meanwhile", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    const move = deferred<CreativeTonieDraft>();
    sendCommand
      .mockReturnValueOnce(move.promise)
      .mockResolvedValueOnce(draftOf("h1/t1", 3, ["b", "a"]));

    const moving = state.updateDraft([entry("b"), entry("a")]);
    const saving = state.saveDraft();
    await Promise.resolve();

    expect(state.submitting.value).toBe("h1/t1");
    // an edit while the save is on its way is not taken
    await state.updateDraft([entry("a"), entry("b")]);
    expect(state.draft.value?.entries.map((e) => e.key)).toEqual(["b", "a"]);
    expect(sendCommand.mock.calls.map((call) => call[0])).toEqual([
      "creative_tonie/draft/update",
    ]);

    move.resolve(draftOf("h1/t1", 2, ["b", "a"]));
    await Promise.all([moving, saving]);
    expect(sendCommand.mock.calls.map((call) => call[0])).toEqual([
      "creative_tonie/draft/update",
      "creative_tonie/save",
    ]);
    expect(state.submitting.value).toBeNull();
  });

  it("drops the queued edits when the draft is discarded", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    const move = deferred<CreativeTonieDraft>();
    sendCommand
      .mockReturnValueOnce(move.promise)
      .mockResolvedValueOnce(draftOf("h1/t1", 4, ["a", "b"]));

    const moves = [
      state.updateDraft([entry("b"), entry("a")]),
      state.updateDraft([entry("a"), entry("b")]),
    ];
    // the first edit is on its way, the second one still queued
    await Promise.resolve();
    const discarding = state.discardDraft();
    move.resolve(draftOf("h1/t1", 2, ["b", "a"]));
    await Promise.all([...moves, discarding]);

    expect(sendCommand.mock.calls.map((call) => call[0])).toEqual([
      "creative_tonie/draft/update",
      "creative_tonie/draft/discard",
    ]);
    expect(state.draft.value?.version).toBe(4);
  });

  it("still sends the queued edits of a tonie the user has left", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b", "c"]);
    const first = deferred<CreativeTonieDraft>();
    sendCommand
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(draftOf("h1/t2", 1, ["z"]))
      .mockResolvedValueOnce(draftOf("h1/t1", 3, ["b", "c", "a"]));

    const moves = [
      state.updateDraft([entry("b"), entry("a"), entry("c")]),
      state.updateDraft([entry("b"), entry("c"), entry("a")]),
    ];
    await Promise.resolve();
    await state.selectTonie("h1/t2");
    first.resolve(draftOf("h1/t1", 2, ["b", "a", "c"]));
    await Promise.all(moves);

    const updates = sendCommand.mock.calls.filter(
      (call) => call[0] === "creative_tonie/draft/update",
    );
    expect(updates.map((call) => call[1].version)).toEqual([1, 2]);
    expect(updates[1][1].entries.map((e: { key: string }) => e.key)).toEqual([
      "b",
      "c",
      "a",
    ]);
    // the draft shown stays the one of the tonie now selected
    expect(state.draft.value?.tonie).toBe("h1/t2");
  });

  it.each([
    ["save", "saveDraft", "creative_tonie/save"],
    ["discard", "discardDraft", "creative_tonie/draft/discard"],
  ] as const)(
    "drops a slow %s answer for a tonie the user has left",
    async (_name, action, command) => {
      const state = await load();
      state.activeKey.value = "h1/t1";
      state.draft.value = draftOf("h1/t1", 1, ["a"]);
      const slow = deferred<CreativeTonieDraft>();
      sendCommand.mockImplementation((name: string) =>
        name === command
          ? slow.promise
          : Promise.resolve(draftOf("h1/t2", 1, ["z"])),
      );

      const submitting = state[action]();
      await vi.waitFor(() =>
        expect(sendCommand).toHaveBeenCalledWith(command, {
          tonie_key: "h1/t1",
        }),
      );
      await state.selectTonie("h1/t2");
      slow.resolve(draftOf("h1/t1", 2, ["a"]));
      await submitting;

      expect(state.draft.value?.tonie).toBe("h1/t2");
    },
  );

  it("adds after the queued edits, and the edits after it keep the new tracks", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    const moved = deferred<CreativeTonieDraft>();
    const added = deferred<CreativeTonieDraft>();
    const movedAgain = deferred<CreativeTonieDraft>();
    sendCommand
      .mockReturnValueOnce(moved.promise)
      .mockReturnValueOnce(added.promise)
      .mockReturnValueOnce(movedAgain.promise);

    const move = state.updateDraft([entry("b"), entry("a")]);
    const add = state.addToDraft(["library://track/n"]);
    // made before the new track shows
    const moveAgain = state.updateDraft([entry("a"), entry("b")]);
    await Promise.resolve();
    expect(sendCommand).toHaveBeenCalledTimes(1);

    moved.resolve(draftOf("h1/t1", 2, ["b", "a"]));
    await vi.waitFor(() => expect(sendCommand).toHaveBeenCalledTimes(2));
    expect(sendCommand.mock.calls[1][0]).toBe("creative_tonie/draft/add");
    added.resolve({ ...draftOf("h1/t1", 3, ["b", "a", "n"]), added: 1 });
    await add;
    // the edit made meanwhile still shows, with the new track at the end
    expect(state.draft.value?.entries.map((e) => e.key)).toEqual([
      "a",
      "b",
      "n",
    ]);

    await vi.waitFor(() => expect(sendCommand).toHaveBeenCalledTimes(3));
    expect(sendCommand.mock.calls[2][1]).toMatchObject({
      version: 3,
      entries: [
        { key: "a", title: "a" },
        { key: "b", title: "b" },
        { key: "n", title: "n" },
      ],
    });
    movedAgain.resolve(draftOf("h1/t1", 4, ["a", "b", "n"]));
    await Promise.all([move, moveAgain]);
    expect(state.draft.value?.version).toBe(4);
  });

  it("saves only once an addition on its way is in", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a"]);
    const added = deferred<CreativeTonieDraft>();
    sendCommand
      .mockReturnValueOnce(added.promise)
      .mockResolvedValueOnce(draftOf("h1/t1", 3, ["a", "n"]));

    const add = state.addToDraft(["library://track/n"]);
    const save = state.saveDraft();
    await Promise.resolve();
    expect(sendCommand).toHaveBeenCalledTimes(1);

    added.resolve({ ...draftOf("h1/t1", 2, ["a", "n"]), added: 1 });
    await Promise.all([add, save]);
    expect(sendCommand.mock.calls.map((call) => call[0])).toEqual([
      "creative_tonie/draft/add",
      "creative_tonie/save",
    ]);
  });

  it("loads the tonies for the menu once and follows the events after that", async () => {
    const state = await load();
    sendCommand.mockResolvedValue({
      active: "h1/t1",
      tonies: [{ key: "h1/t1", name: "Lion" }],
    });

    await state.followTonies();
    await state.followTonies();

    expect(sendCommand).toHaveBeenCalledTimes(1);
    expect(state.tonies.value.map((t) => t.name)).toEqual(["Lion"]);
    expect(subscribe).toHaveBeenCalledTimes(1);

    sendCommand.mockResolvedValue({
      active: "h1/t1",
      tonies: [{ key: "h1/t1", name: "Fox" }],
    });
    const onEvent = (subscribe.mock.calls[0] as unknown[])[1] as (event: {
      data: unknown;
    }) => void;
    onEvent({ data: { event: "updated", tonie: "h1/t1" } });
    // without an open view only the list is reloaded, not a draft
    await vi.waitFor(() =>
      expect(state.tonies.value.map((t) => t.name)).toEqual(["Fox"]),
    );
    expect(sendCommand.mock.calls.map((call) => call[0])).toEqual([
      "creative_tonie/tonies",
      "creative_tonie/tonies",
    ]);
  });

  it("asks the server again for the menu after a failed load", async () => {
    const state = await load();
    sendCommand.mockRejectedValueOnce(new Error("unavailable"));
    await expect(state.followTonies()).rejects.toThrow("unavailable");

    sendCommand.mockResolvedValueOnce({ active: null, tonies: [] });
    await state.followTonies();

    expect(sendCommand).toHaveBeenCalledTimes(2);
  });

  it("does not save when a queued edit was refused, and says so", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    sendCommand
      .mockRejectedValueOnce(new Error("changed in the meantime"))
      .mockResolvedValueOnce(draftOf("h1/t1", 5, ["a", "b", "x"]));

    void state.updateDraft([entry("b"), entry("a")]);
    await state.saveDraft();

    expect(sendCommand.mock.calls.map((call) => call[0])).toEqual([
      "creative_tonie/draft/update",
      "creative_tonie/draft",
    ]);
    expect(toast.warning).toHaveBeenCalledWith(
      "providers.creative_tonie.toast.not_saved",
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("drops the edits made while the draft of the server is fetched after a refusal", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    const fetched = deferred<CreativeTonieDraft>();
    sendCommand
      .mockRejectedValueOnce(new Error("changed in the meantime"))
      .mockReturnValueOnce(fetched.promise);

    const refused = state.updateDraft([entry("b"), entry("a")]);
    await vi.waitFor(() => expect(sendCommand).toHaveBeenCalledTimes(2));
    const meanwhile = state.updateDraft([entry("a"), entry("b")]);
    fetched.resolve(draftOf("h1/t1", 5, ["a", "b", "x"]));
    await Promise.all([refused, meanwhile]);

    // the edit made on the old draft is not sent on top of the new one
    expect(sendCommand).toHaveBeenCalledTimes(2);
    expect(state.draft.value?.version).toBe(5);
  });

  it("settles a refused edit also when the draft can not be fetched", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    sendCommand
      .mockRejectedValueOnce(new Error("changed in the meantime"))
      .mockRejectedValueOnce(new Error("connection lost"));

    await expect(
      state.updateDraft([entry("b"), entry("a")]),
    ).resolves.toBeUndefined();
  });

  it("shows an edit as a change at once", async () => {
    const state = await load();
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    sendCommand.mockReturnValueOnce(deferred<CreativeTonieDraft>().promise);

    void state.updateDraft([entry("b"), entry("a")]);

    expect(state.draft.value?.dirty).toBe(true);
  });

  it("drops a draft fetched before the answer to an edit", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a", "b"]);
    const fetched = deferred<CreativeTonieDraft>();
    const updated = deferred<CreativeTonieDraft>();
    sendCommand
      .mockReturnValueOnce(fetched.promise)
      .mockReturnValueOnce(updated.promise);

    const selecting = state.selectTonie("h1/t1");
    const move = state.updateDraft([entry("b"), entry("a")]);
    updated.resolve(draftOf("h1/t1", 2, ["b", "a"]));
    await move;
    fetched.resolve(draftOf("h1/t1", 1, ["a", "b"]));
    await selecting;

    expect(state.draft.value?.version).toBe(2);
  });

  it("drops the draft of a tonie that is gone", async () => {
    const state = await load();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a"]);
    sendCommand
      .mockResolvedValueOnce(tonieList("h1/t2"))
      .mockResolvedValueOnce(draftOf("h1/t2", 1, ["z"]));

    await state.loadTonies();

    expect(state.activeKey.value).toBe("h1/t2");
    expect(state.draft.value?.tonie).toBe("h1/t2");
    expect(state.sources.value).toEqual(["local"]);
  });

  it("follows an event quietly, and the draft only for the tonie shown", async () => {
    const state = await load();
    const stop = state.watchServer();
    state.activeKey.value = "h1/t1";
    state.draft.value = draftOf("h1/t1", 1, ["a"]);
    const list = deferred<ReturnType<typeof tonieList>>();
    sendCommand.mockReturnValueOnce(list.promise);

    eventHandler()({ data: { event: "updated", tonie: "h1/t2" } });
    expect(state.loading.value).toBe(false);
    list.resolve(tonieList("h1/t1", "h1/t2"));
    await vi.waitFor(() => expect(state.tonies.value).toHaveLength(2));
    await Promise.resolve();
    expect(sendCommand.mock.calls.map((call) => call[0])).toEqual([
      "creative_tonie/tonies",
    ]);

    sendCommand
      .mockResolvedValueOnce(tonieList("h1/t1", "h1/t2"))
      .mockResolvedValueOnce(draftOf("h1/t1", 2, ["a", "b"]));
    eventHandler()({ data: { event: "updated", tonie: "h1/t1" } });
    await vi.waitFor(() => expect(state.draft.value?.version).toBe(2));
    stop();
  });
});
