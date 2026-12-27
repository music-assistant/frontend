import SendspinSyncPlayerPicker from "@/components/sendspin-sync/SendspinSyncPlayerPicker.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";

const KEYS = "providers.sendspin.calibration.pick";
const MANUAL = "providers.sendspin.calibration.manual";

const PLAYERS = [
  {
    player_id: "living",
    name: "Living room",
    busy: false,
    adjustable: true,
    silent: false,
  },
  {
    player_id: "kitchen",
    name: "Kitchen",
    busy: true,
    adjustable: true,
    silent: false,
  },
];

/** The two speakers above and a muted one, which nothing can pick. */
const WITH_MUTED = [
  ...PLAYERS,
  {
    player_id: "study",
    name: "Study",
    busy: false,
    adjustable: true,
    silent: true,
  },
];

/**
 * Mount the picker.
 *
 * Attach to the document for a test that clicks a row: a label only forwards a
 * click to the control its `for` names once the tree is in the document.
 */
function mountPicker(
  props: Partial<InstanceType<typeof SendspinSyncPlayerPicker>["$props"]> = {},
  attachToDocument = false,
) {
  return mount(SendspinSyncPlayerPicker, {
    props: {
      players: PLAYERS,
      selected: [],
      disabled: false,
      ...props,
    },
    ...(attachToDocument ? { attachTo: document.body } : {}),
    // Interpolations are appended so a test can assert the counts a line gives.
    global: {
      mocks: {
        $t: (key: string, values: unknown[] | number = []) =>
          [key, ...[values].flat()].join(" "),
      },
    },
  });
}

/** The Start button, which is the only one in the footer. */
function startButton(wrapper: ReturnType<typeof mountPicker>) {
  return wrapper.findAll("button").at(-1)!;
}

/** The header button that picks every speaker, or clears them, by its label. */
function toggleAllButton(
  wrapper: ReturnType<typeof mountPicker>,
  label: "select_all" | "clear",
) {
  return wrapper
    .findAll("button")
    .find((button) => button.text() === `${KEYS}.${label}`)!;
}

describe("SendspinSyncPlayerPicker", () => {
  // An attached row left behind would shadow the next one: the checkbox finds
  // its label with a document-wide query, and the first match wins.
  enableAutoUnmount(afterEach);

  it("lists every speaker a session can run against", () => {
    const wrapper = mountPicker();

    expect(wrapper.text()).toContain("Living room");
    expect(wrapper.text()).toContain("Kitchen");
    // The group is labelled for a screen reader without repeating on screen.
    expect(wrapper.find("legend").classes()).toContain("sr-only");
  });

  it("says that speakers playing together belong in one run", () => {
    const hint = mountPicker().find('[data-testid="sendspin-sync-one-run"]');

    expect(hint.text()).toBe(
      `${KEYS}.how.together.title${KEYS}.how.together.description`,
    );
  });

  it("leaves the one-run hint out when there is nothing to pick", () => {
    const wrapper = mountPicker({ players: [] });

    expect(wrapper.find('[data-testid="sendspin-sync-one-run"]').exists()).toBe(
      false,
    );
  });

  it("marks a speaker that is playing the user's own content", () => {
    expect(mountPicker().text()).toContain(`${KEYS}.busy`);
  });

  it("offers a speaker nothing can set a delay on, and says so", async () => {
    const wrapper = mountPicker({
      players: [PLAYERS[0], { ...PLAYERS[1], adjustable: false }],
    });

    expect(wrapper.text()).toContain(`${MANUAL}.badge`);
    // Leaving it out is the failure this marking exists to prevent: it is
    // measurable, and the number is the whole deliverable for it.
    expect(wrapper.text()).toContain(`${KEYS}.manual`);
    await wrapper.findAll('[data-slot="checkbox"]')[1].trigger("click");
    expect(wrapper.emitted("update:selected")).toEqual([[["kitchen"]]]);
  });

  it("says nothing about manual delays when every speaker takes one", () => {
    const wrapper = mountPicker();

    expect(wrapper.text()).not.toContain(`${MANUAL}.badge`);
    expect(wrapper.text()).not.toContain(`${KEYS}.manual`);
  });

  it("says there is nothing to calibrate rather than an empty list", () => {
    const wrapper = mountPicker({ players: [] });

    expect(wrapper.text()).toContain(`${KEYS}.none.title`);
    expect(wrapper.find("fieldset").exists()).toBe(false);
  });

  it("keeps the order the speakers were ticked in", async () => {
    const wrapper = mountPicker({ selected: ["kitchen"] });

    await wrapper.findAll('[data-slot="checkbox"]')[0].trigger("click");

    // That order is the order they will be walked, and the first one is what every
    // other reading ends up relative to.
    expect(wrapper.emitted("update:selected")).toEqual([
      [["kitchen", "living"]],
    ]);
  });

  it("ticks a speaker from anywhere on its row, not just the box", async () => {
    const wrapper = mountPicker({}, true);

    // The row is the label, so clicking the name forwards to its checkbox.
    await wrapper.find("label span").trigger("click");

    expect(wrapper.emitted("update:selected")).toEqual([[["living"]]]);
  });

  it("ignores the row while a run is already in flight", async () => {
    const wrapper = mountPicker({ disabled: true }, true);

    // Nothing on the row guards this — the disabled checkbox is what swallows
    // the click the label forwards to it.
    await wrapper.find("label span").trigger("click");

    expect(wrapper.emitted("update:selected")).toBeUndefined();
  });

  it("removes a speaker that is ticked off again", async () => {
    const wrapper = mountPicker({ selected: ["living", "kitchen"] });

    await wrapper.findAll('[data-slot="checkbox"]')[0].trigger("click");

    expect(wrapper.emitted("update:selected")).toEqual([[["kitchen"]]]);
  });

  it("will not start against fewer than two speakers", () => {
    expect(startButton(mountPicker()).attributes("disabled")).toBeDefined();
    expect(
      startButton(mountPicker({ selected: ["living"] })).attributes("disabled"),
    ).toBeDefined();
    expect(
      startButton(mountPicker({ selected: ["living", "kitchen"] })).attributes(
        "disabled",
      ),
    ).toBeUndefined();
  });

  it("warns before taking a speaker off what it was playing", async () => {
    const wrapper = mountPicker({ selected: ["living", "kitchen"] });

    expect(wrapper.text()).toContain(`${KEYS}.takeover.title`);
    expect(wrapper.text()).toContain(`${KEYS}.start_takeover`);

    // The flag tells the run to force the takeover the user has now been shown.
    await startButton(wrapper).trigger("click");
    expect(wrapper.emitted("start")).toEqual([[true]]);
  });

  it("says what the house is in for before anything is touched", () => {
    const text = mountPicker().text();

    expect(text).toContain(`${KEYS}.how.quiet.title`);
    expect(text).toContain(`${KEYS}.how.quiet.description`);
    expect(text).toContain(`${KEYS}.microphone`);
  });

  it("marks a speaker nobody could hear, and will not have it picked", async () => {
    const wrapper = mountPicker(
      { players: [PLAYERS[0], { ...PLAYERS[1], silent: true }] },
      true,
    );

    // The server refuses a muted speaker, so it is said here, where turning it
    // up is one step away, and not after the start has failed.
    expect(wrapper.text()).toContain(`${KEYS}.silent_row`);
    const box = wrapper.findAll('[data-slot="checkbox"]')[1];
    expect(box.attributes("disabled")).toBeDefined();
    await wrapper.findAll("label")[1].find("span").trigger("click");
    expect(wrapper.emitted("update:selected")).toBeUndefined();
  });

  it("says nothing about muted speakers when none is", () => {
    expect(mountPicker().text()).not.toContain(`${KEYS}.silent`);
  });

  it("says how much of the result will be entered by hand, before the walk", () => {
    const players = [PLAYERS[0], { ...PLAYERS[1], adjustable: false }];

    expect(mountPicker({ players }).text()).not.toContain(
      `${KEYS}.some_manual`,
    );
    expect(
      mountPicker({ players, selected: ["living", "kitchen"] }).text(),
    ).toContain(`${KEYS}.some_manual 1 2`);
  });

  it("warns when nothing picked can be corrected from here", () => {
    const wrapper = mountPicker({
      players: PLAYERS.map((player) => ({ ...player, adjustable: false })),
      selected: ["living", "kitchen"],
    });

    // Still worth walking, so it can start. But nothing will be changed for the
    // user, and that is better heard now than at the end.
    expect(wrapper.text()).toContain(`${KEYS}.all_manual`);
    expect(startButton(wrapper).attributes("disabled")).toBeUndefined();
  });

  it("will not start on a browser that has no microphone to ask for", () => {
    const wrapper = mountPicker({
      selected: ["living", "kitchen"],
      blocked: true,
    });

    expect(startButton(wrapper).attributes("disabled")).toBeDefined();
    // And does not promise a prompt that is not coming.
    expect(wrapper.text()).not.toContain(`${KEYS}.microphone`);
  });

  it("takes one tap on Start while the microphone prompt is up", () => {
    const wrapper = mountPicker({
      selected: ["living", "kitchen"],
      starting: true,
    });

    expect(startButton(wrapper).attributes("disabled")).toBeDefined();
  });

  it("does not mention a takeover when nothing picked is playing", async () => {
    const wrapper = mountPicker({
      players: [PLAYERS[0], { ...PLAYERS[1], busy: false }],
      selected: ["living", "kitchen"],
    });

    expect(wrapper.text()).not.toContain(`${KEYS}.takeover.title`);

    await startButton(wrapper).trigger("click");
    expect(wrapper.emitted("start")).toEqual([[false]]);
  });

  it("selects every speaker that can be picked, after the ones already picked", async () => {
    const wrapper = mountPicker({ players: WITH_MUTED, selected: ["kitchen"] });

    await toggleAllButton(wrapper, "select_all").trigger("click");

    expect(wrapper.emitted("update:selected")).toEqual([
      [["kitchen", "living"]],
    ]);
  });

  it("clears the selection once every speaker that can be picked is", async () => {
    const wrapper = mountPicker({
      players: WITH_MUTED,
      selected: ["living", "kitchen"],
    });

    await toggleAllButton(wrapper, "clear").trigger("click");

    expect(wrapper.emitted("update:selected")).toEqual([[[]]]);
  });

  it("asks for two speakers until two are picked, then counts them", () => {
    expect(mountPicker().text()).toContain(`${KEYS}.minimum`);
    expect(mountPicker({ selected: ["living"] }).text()).toContain(
      `${KEYS}.minimum`,
    );

    const text = mountPicker({ selected: ["living", "kitchen"] }).text();
    expect(text).toContain(`${KEYS}.picked 2`);
    expect(text).not.toContain(`${KEYS}.minimum`);
  });
});
