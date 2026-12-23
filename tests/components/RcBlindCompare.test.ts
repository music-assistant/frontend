import RcBlindCompare from "@/components/room-correction/RcBlindCompare.vue";
import type {
  BlindBlock,
  BlindResult,
  BlindSound,
} from "@/composables/room-correction/types";
import type { serverClient } from "@/composables/room-correction/serverClient";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { client, events } = vi.hoisted(() => {
  const events: ((blind: BlindBlock | null) => void)[] = [];
  return {
    events,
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
    } satisfies Partial<typeof serverClient>,
  };
});

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));

enableAutoUnmount(afterEach);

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
const RESULT: BlindResult = {
  sounds: [
    { variant: "parametric", options: null },
    { variant: "detailed", options: null },
  ],
  picks: [8, 0],
  same: 0,
  identical: { trials: 1, same: 1 },
  verdict: "prefers",
  preferred: 0,
};
const DONE: BlindBlock = {
  ...BLOCK,
  trial_index: 9,
  playing_label: null,
  done: true,
  result: RESULT,
};
const DETAILED: BlindSound = { variant: "detailed", options: null };
const NO_DIPS: BlindSound = {
  variant: "parametric",
  options: { dip_lift: true },
};

beforeEach(() => {
  vi.clearAllMocks();
  events.length = 0;
});

async function mountCompare(
  block: BlindBlock | null,
  alternatives: BlindSound[] = [DETAILED],
  playing = true,
) {
  client.blindGet.mockResolvedValue(block);
  const wrapper = mount(RcBlindCompare, {
    props: {
      sessionId: "session-1",
      control: { variant: "parametric", options: null },
      alternatives,
      soundName: (sound) => sound.variant,
      playing,
    },
    global: { plugins: [i18n] },
    attachTo: document.body,
  });
  await flushPromises();
  const named = (label: string) =>
    wrapper.get<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const button = (text: string) =>
    wrapper.findAll("button").find((item) => item.text() === text)!;
  const status = () => wrapper.get('[data-testid="blind-status"]').text();
  return { wrapper, named, button, status };
}

async function update(block: BlindBlock) {
  events.at(-1)!(block);
  await flushPromises();
}

describe("RcBlindCompare", () => {
  it("takes an answer exactly while the server does", async () => {
    const { named } = await mountCompare(BLOCK);
    client.blindAnswer.mockReturnValue(new Promise(() => {}));
    const blocked = () => named("Pick sound 1").attributes("aria-disabled");
    expect(blocked()).toBe("true");
    await named("Pick sound 1").trigger("click");

    await update({ ...BLOCK, playing_label: "2", switching: true });
    expect(blocked()).toBe("true");
    await named("Pick sound 1").trigger("click");
    expect(client.blindAnswer).not.toHaveBeenCalled();

    await update({ ...BLOCK, playing_label: "2", can_answer: true });
    expect(blocked()).toBeUndefined();
    await named("Pick sound 1").trigger("click");
    expect(client.blindAnswer).toHaveBeenCalledOnce();
  });

  it("says why no answer counts yet, in a line that keeps its place", async () => {
    const { wrapper, status } = await mountCompare(BLOCK);
    expect(status()).toBe(
      "Listen to each for 5 seconds without switching, then answer.",
    );

    await update({ ...BLOCK, playing_label: "2", switching: true });
    expect(status()).toBe(
      "Switching. Some speakers take a few seconds to change.",
    );

    await wrapper.setProps({ playing: false });
    expect(status()).toBe(
      "The comparison waits for music. Close this and press play.",
    );

    await wrapper.setProps({ playing: true });
    await update({ ...BLOCK, playing_label: "2", can_answer: true });
    expect(status()).toBe("");
  });

  it("keeps the keyboard on a button while its switch is under way", async () => {
    const { named } = await mountCompare(BLOCK);
    let heard!: (block: BlindBlock) => void;
    client.blindPlay.mockReturnValue(
      new Promise((resolve) => (heard = resolve)),
    );
    const second = named("Play sound 2");
    second.element.focus();

    await second.trigger("click");
    expect(second.attributes("aria-disabled")).toBe("true");
    expect(second.attributes("disabled")).toBeUndefined();
    expect(document.activeElement).toBe(second.element);

    heard({ ...BLOCK, playing_label: "2" });
    await flushPromises();
    expect(second.attributes("aria-disabled")).toBeUndefined();
    expect(document.activeElement).toBe(second.element);
  });

  it("takes the keyboard to the sounds with each round and to the result", async () => {
    const { wrapper, named, button } = await mountCompare(null);
    button("Start").element.focus();
    client.blindStart.mockResolvedValue(BLOCK);
    await button("Start").trigger("click");
    await flushPromises();
    expect(document.activeElement).toBe(named("Play sound 1").element);

    await update({ ...BLOCK, playing_label: "2", can_answer: true });
    named("Pick sound 2").element.focus();
    await update({ ...BLOCK, trial_index: 1 });
    expect(document.activeElement).toBe(named("Play sound 1").element);

    await update(DONE);
    expect(document.activeElement).toBe(wrapper.element);
  });

  it("leaves the keyboard where it is when a round starts elsewhere", async () => {
    const { button } = await mountCompare(BLOCK);
    button("Stop").element.focus();

    await update({ ...BLOCK, trial_index: 1 });

    expect(document.activeElement).toBe(button("Stop").element);
  });

  it("sends one command for a double tap", async () => {
    const { named, button } = await mountCompare(null);
    let answered!: (block: BlindBlock) => void;
    const pending = () => new Promise((resolve) => (answered = resolve));
    const doubleTap = async ({ element }: { element: HTMLButtonElement }) => {
      element.click();
      element.click();
      await flushPromises();
    };

    client.blindStart.mockImplementation(pending);
    await doubleTap(button("Start"));
    expect(client.blindStart).toHaveBeenCalledOnce();
    answered(BLOCK);
    await flushPromises();

    client.blindPlay.mockImplementation(pending);
    await doubleTap(named("Play sound 2"));
    answered({ ...BLOCK, playing_label: "2", can_answer: true });
    await flushPromises();
    // a slower second tap would start the listening time over
    await named("Play sound 2").trigger("click");
    expect(client.blindPlay).toHaveBeenCalledOnce();

    client.blindAnswer.mockImplementation(pending);
    await doubleTap(named("Pick sound 1"));
    expect(client.blindAnswer).toHaveBeenCalledOnce();
  });

  it("shows the verdict the last answer returns without stopping the block", async () => {
    const { wrapper, named } = await mountCompare({
      ...BLOCK,
      trial_index: 8,
      playing_label: "2",
      can_answer: true,
    });
    client.blindAnswer.mockResolvedValue(DONE);

    await named("Pick sound 1").trigger("click");
    await flushPromises();

    expect(client.blindAnswer).toHaveBeenCalledWith("session-1", "1");
    expect(wrapper.text()).toContain("You preferred parametric in 8 of 8.");
    expect(client.blindStop).not.toHaveBeenCalled();
  });

  it("tells about the round that counts for neither sound", async () => {
    const { wrapper } = await mountCompare(DONE);
    expect(wrapper.text()).toContain(
      "1 more round played the same sound as 1 and 2. It does not count.",
    );

    await update({
      ...BLOCK,
      trial_index: 2,
      playing_label: null,
      result: {
        ...RESULT,
        picks: [2, 0],
        identical: { trials: 0, same: 0 },
        verdict: "incomplete",
        preferred: null,
      },
    });
    expect(wrapper.text()).toContain(
      "Stopped before the end: 2 to 0, no difference: 0.",
    );
    expect(wrapper.text()).not.toContain("same sound as 1 and 2");
  });

  it.each<[[number, number], number, string]>([
    [
      [7, 1],
      0,
      "No clear preference: 7 to 1, no difference: 0. This could still be chance.",
    ],
    [[0, 0], 8, "No clear preference: 0 to 0, no difference: 8."],
  ])(
    "says that %j picks, %i without a difference, prove no preference",
    async (picks, same, verdict) => {
      const { wrapper } = await mountCompare({
        ...DONE,
        result: {
          ...RESULT,
          picks,
          same,
          verdict: "no_preference",
          preferred: null,
        },
      });

      expect(wrapper.findAll("p").map((item) => item.text())).toContain(
        verdict,
      );
    },
  );

  it("offers no start before the server told whether a block runs", async () => {
    let answer!: (block: BlindBlock) => void;
    client.blindGet.mockReturnValue(
      new Promise((resolve) => (answer = resolve)),
    );
    const wrapper = mount(RcBlindCompare, {
      props: {
        sessionId: "session-1",
        control: { variant: "parametric", options: null },
        alternatives: [DETAILED],
        soundName: (sound) => sound.variant,
        playing: true,
      },
      global: { plugins: [i18n] },
    });
    expect(wrapper.find('[role="status"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Start");

    answer(BLOCK);
    await flushPromises();

    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("Round 1 of 9");
  });

  it("offers no switch when what plays now won", async () => {
    const { wrapper } = await mountCompare(DONE);

    expect(wrapper.text()).not.toContain("Use this");
  });

  it("offers to use the other sound when it won", async () => {
    const { wrapper } = await mountCompare({
      ...DONE,
      result: { ...RESULT, picks: [0, 7], same: 1, preferred: 1 },
    });

    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Use this one")!
      .trigger("click");

    expect(wrapper.emitted("use")).toEqual([[DETAILED]]);
  });

  it("keeps the picked comparison when another one joins the list", async () => {
    const { wrapper } = await mountCompare(null, [DETAILED, NO_DIPS]);
    await wrapper.findAll('[role="radio"]')[1].trigger("click");

    await wrapper.setProps({
      alternatives: [
        { variant: "bass_timing", options: null },
        DETAILED,
        NO_DIPS,
      ],
    });
    await wrapper
      .findAll("button")
      .find((button) => button.text() === "Start")!
      .trigger("click");

    expect(client.blindStart).toHaveBeenCalledWith("session-1", [
      { variant: "parametric", options: null },
      NO_DIPS,
    ]);
  });
});
