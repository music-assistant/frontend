import RcBlindCompare from "@/components/room-correction/RcBlindCompare.vue";
import type {
  BlindBlock,
  BlindResult,
  BlindSound,
} from "@/composables/room-correction/types";
import type { serverClient } from "@/composables/room-correction/serverClient";
import { i18n } from "@/plugins/i18n";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
  picks: [7, 1],
  same: 0,
  identical: { trials: 1, same: 1 },
  verdict: "prefers",
  preferred: 0,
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
  });
  await flushPromises();
  const answer = () =>
    wrapper.find('button[aria-label="Pick sound 1"]').attributes("disabled");
  return { wrapper, answer };
}

async function update(block: BlindBlock) {
  events.at(-1)!(block);
  await flushPromises();
}

describe("RcBlindCompare", () => {
  it("takes an answer exactly while the server does", async () => {
    const { answer } = await mountCompare(BLOCK);
    expect(answer()).toBeDefined();

    await update({ ...BLOCK, can_answer: true });
    expect(answer()).toBeUndefined();

    await update({ ...BLOCK, playing_label: "2", switching: true });
    expect(answer()).toBeDefined();
  });

  it("tells a paused listener why no answer counts", async () => {
    const { wrapper } = await mountCompare(BLOCK, [DETAILED], false);

    expect(wrapper.text()).toContain("The music is paused.");
    expect(wrapper.text()).not.toContain("Listen to each for at least");
  });

  it("says that a label switch takes a moment until it is heard", async () => {
    const { wrapper } = await mountCompare({ ...BLOCK, switching: true });

    expect(wrapper.text()).toContain(
      "Switching. Some speakers take a few seconds to change.",
    );
  });

  it("shows the verdict the last answer returns without stopping the block", async () => {
    const { wrapper } = await mountCompare({
      ...BLOCK,
      trial_index: 8,
      can_answer: true,
    });
    client.blindAnswer.mockResolvedValue({
      ...BLOCK,
      trial_index: 9,
      done: true,
      result: RESULT,
    });

    await wrapper.get('button[aria-label="Pick sound 1"]').trigger("click");
    await flushPromises();

    expect(client.blindAnswer).toHaveBeenCalledWith("session-1", "1");
    expect(wrapper.text()).toContain("You preferred parametric in 7 of 8.");
    expect(client.blindStop).not.toHaveBeenCalled();
  });

  it("tells about the round that counts for neither sound", async () => {
    const { wrapper } = await mountCompare({
      ...BLOCK,
      done: true,
      result: RESULT,
    });
    expect(wrapper.text()).toContain(
      "1 more round played the same sound as 1 and 2. It does not count.",
    );

    await update({
      ...BLOCK,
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
    const { wrapper } = await mountCompare({
      ...BLOCK,
      done: true,
      result: RESULT,
    });

    expect(wrapper.text()).not.toContain("Use this");
  });

  it("offers to use the other sound when it won", async () => {
    const { wrapper } = await mountCompare({
      ...BLOCK,
      done: true,
      result: { ...RESULT, picks: [1, 7], preferred: 1 },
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
