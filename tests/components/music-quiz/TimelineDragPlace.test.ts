import TimelineDragPlace from "@/components/music-quiz/answer-types/timeline/TimelineDragPlace.vue";
import type { MusicQuizTimelineEntry } from "@/composables/music-quiz/useMusicQuiz";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown[] = []) =>
    values.length ? `${key}:${values.join(",")}` : key,
}));

// helpers/utils transitively imports router/auth, which need a real browser
vi.mock("@/helpers/utils", () => ({
  getMediaImageUrl: (url: string) => url,
}));

function entry(id: string, year: number): MusicQuizTimelineEntry {
  return {
    entry_id: id,
    release_year: year,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    track_uri: `library://track/${id}`,
    image_url: null,
    is_anchor: false,
  };
}

const ENTRIES = [entry("a", 1996), entry("b", 2015)];

const SONG = '[data-testid="timeline-drag-song"]';
const SPACE = '[data-testid="timeline-space"]';
const AFTER_SONG = '[data-testid="after-song"]';
const ANNOUNCEMENT = '[aria-live="polite"]';
const POINTER = { button: 0, isPrimary: true, pointerId: 1, buttons: 1 };

enableAutoUnmount(afterEach);

describe("TimelineDragPlace", () => {
  it("starts the song at the top with the drag hint", () => {
    const wrapper = mountPlace();

    expect(rowKinds(wrapper)).toEqual(["song", "entry", "entry", "end"]);
    expect(wrapper.get(SONG).text()).toContain(
      "providers.music_quiz.timeline_drag_hint",
    );
    expect(wrapper.get(SONG).attributes("tabindex")).toBe("0");
    expect(wrapper.emitted()).not.toHaveProperty("update:position");
    expect(wrapper.emitted()).not.toHaveProperty("lock");
  });

  it("shows a gap at the top, between the songs and at the bottom", async () => {
    const wrapper = mountPlace();
    const gaps = wrapper.findAll('[data-testid="timeline-gap"]');

    expect(gaps).toHaveLength(3);
    await gaps[0]!.trigger("click");
    await gaps[1]!.trigger("click");
    await gaps[2]!.trigger("click");
    expect(wrapper.emitted("update:position")).toEqual([[0], [1], [2]]);
  });

  it("drops the gaps once the song is placed or the spaces open", async () => {
    const wrapper = mountPlace({ position: 1 });
    expect(wrapper.find('[data-testid="timeline-gap"]').exists()).toBe(false);

    await wrapper.setProps({ position: null });
    expect(wrapper.findAll('[data-testid="timeline-gap"]')).toHaveLength(3);
    await wrapper.get(SONG).trigger("keydown", { key: "Enter" });
    await flushPromises();
    expect(wrapper.find('[data-testid="timeline-gap"]').exists()).toBe(false);
  });

  it("grows the gap the waiting song is dragged over, not when it's pulled aside", async () => {
    const wrapper = mountPlace();
    const pointer = { button: 0, isPrimary: true, pointerId: 1, buttons: 1 };
    const grown = () =>
      wrapper
        .findAll('[data-testid="timeline-gap"]')
        .map((gap) => gap.classes().includes("h-(--timeline-song-height)"));

    await wrapper
      .get(SONG)
      .trigger("pointerdown", { ...pointer, clientX: 0, clientY: 0 });
    // Without layout every song's middle is 0, so a drag down passes them
    // all and the bottom gap grows.
    window.dispatchEvent(
      new PointerEvent("pointermove", { ...pointer, clientX: 0, clientY: 30 }),
    );
    await nextTick();
    expect(grown()).toEqual([false, false, true]);

    window.dispatchEvent(
      new PointerEvent("pointermove", {
        ...pointer,
        clientX: 300,
        clientY: 30,
      }),
    );
    await nextTick();
    expect(grown()).toEqual([false, false, false]);

    window.dispatchEvent(new PointerEvent("pointerup", pointer));
    await flushPromises();
  });

  it("ignores a gap tap while a dropped song is still landing", async () => {
    const wrapper = mountPlace();
    wrapper.get(SONG).element.parentElement!.dataset.dragging = "true";

    await wrapper.get('[data-testid="timeline-gap"]').trigger("click");

    expect(wrapper.emitted()).not.toHaveProperty("update:position");
  });

  it("ignores the arrow keys while a dropped song is still landing", async () => {
    const wrapper = mountPlace({ position: 1 });
    wrapper.get(SONG).element.parentElement!.dataset.dragging = "true";

    await wrapper.get(SONG).trigger("keydown", { key: "ArrowDown" });

    expect(wrapper.emitted()).not.toHaveProperty("update:position");
  });

  it.each([
    { from: null, key: "ArrowUp", to: 0 },
    { from: null, key: "ArrowDown", to: 1 },
    { from: 1, key: "ArrowUp", to: 0 },
    { from: 1, key: "ArrowDown", to: 2 },
    { from: 0, key: "ArrowUp", to: 0 },
    { from: 2, key: "ArrowDown", to: 2 },
  ])(
    "moves the song from $from to gap $to on $key",
    async ({ from, key, to }) => {
      const wrapper = mountPlace({ position: from });

      await wrapper.get(SONG).trigger("keydown", { key });

      expect(wrapper.emitted("update:position")).toEqual([[to]]);
    },
  );

  it("announces where the song moved, with the songs around it", async () => {
    const wrapper = mountPlace({ position: 1 });

    await wrapper.get(SONG).trigger("keydown", { key: "ArrowDown" });

    expect(wrapper.get(ANNOUNCEMENT).text()).toBe(
      "providers.music_quiz.timeline_position_after:2015,Song b",
    );
  });

  it("announces that the song is locked in", async () => {
    const wrapper = mountPlace({ position: 1 });

    await wrapper.setProps({ locked: true });

    expect(wrapper.get(ANNOUNCEMENT).text()).toBe(
      "providers.music_quiz.timeline_locked_in",
    );
  });

  it("opens a space in every gap on Enter and focuses the first", async () => {
    const wrapper = mountPlace();
    const song = wrapper.get(SONG);

    await song.trigger("keydown", { key: "Enter" });
    await flushPromises();

    const spaces = wrapper.findAll(SPACE);
    expect(spaces).toHaveLength(ENTRIES.length + 1);
    expect(spaces[0].attributes("aria-label")).toBe(
      "providers.music_quiz.timeline_place_before:1996,Song a",
    );
    expect(document.activeElement).toBe(spaces[0].element);
    expect(song.attributes("aria-expanded")).toBe("true");
    expect(song.text()).toContain("providers.music_quiz.timeline_tap_hint");
    expect(wrapper.emitted()).not.toHaveProperty("update:position");
  });

  it("opens spaces on a tap, except where a placed song already sits", async () => {
    const wrapper = mountPlace({ position: 1 });

    await tapSong(wrapper);

    expect(wrapper.emitted()).not.toHaveProperty("update:position");
    expect(rowKinds(wrapper)).toEqual([
      "space",
      "entry",
      "song",
      "entry",
      "space",
    ]);
  });

  it("opens the spaces on a click with no press, as assistive technology sends", async () => {
    const wrapper = mountPlace({ position: 1 });

    await wrapper.get(SONG).trigger("click");
    await flushPromises();

    const spaces = wrapper.findAll(SPACE);
    expect(spaces).toHaveLength(ENTRIES.length);
    expect(document.activeElement).toBe(spaces[0].element);

    await wrapper.get(SONG).trigger("click");
    await flushPromises();
    expect(wrapper.findAll(SPACE)).toHaveLength(0);
  });

  it("still opens the spaces on such a click after a press that no click followed", async () => {
    const wrapper = mountPlace({ position: 1 });

    // A right-button press: the browser sends no click after it.
    await wrapper.get(SONG).trigger("pointerdown", { ...POINTER, button: 2 });
    await wrapper.get(SONG).trigger("click");
    await flushPromises();

    expect(wrapper.findAll(SPACE)).toHaveLength(ENTRIES.length);
  });

  it("does not take the click after a tap as a second tap", async () => {
    const wrapper = mountPlace({ position: 1 });

    await tapSong(wrapper);
    await wrapper.get(SONG).trigger("click", { detail: 1 });
    await flushPromises();

    expect(wrapper.findAll(SPACE)).toHaveLength(ENTRIES.length);
  });

  it("places the song in the tapped space and closes the spaces", async () => {
    const wrapper = mountPlace();
    await openSpaces(wrapper);

    await wrapper.findAll(SPACE)[2].trigger("click");
    await flushPromises();

    expect(wrapper.emitted("update:position")).toEqual([[2]]);
    expect(wrapper.findAll(SPACE)).toHaveLength(0);
    expect(wrapper.get(SONG).attributes("aria-expanded")).toBe("false");
    // the keyboard stays on the song rather than a space that went away
    expect(document.activeElement).toBe(wrapper.get(SONG).element);
  });

  it.each(["Enter", " "])(
    "opens the spaces on %j for a placed song, without locking it in",
    async (key) => {
      const wrapper = mountPlace({ position: 1 });

      await wrapper.get(SONG).trigger("keydown", { key });
      await flushPromises();

      const spaces = wrapper.findAll(SPACE);
      expect(spaces).toHaveLength(ENTRIES.length);
      expect(document.activeElement).toBe(spaces[0].element);
      expect(wrapper.emitted()).not.toHaveProperty("lock");
      expect(wrapper.emitted()).not.toHaveProperty("update:position");

      await wrapper.get(SONG).trigger("keydown", { key });
      await flushPromises();
      expect(wrapper.findAll(SPACE)).toHaveLength(0);
    },
  );

  it("takes a locked song out of the tab order and shows what follows it", async () => {
    const wrapper = mountPlace({ position: 1 });
    expect(wrapper.find(AFTER_SONG).exists()).toBe(false);

    await wrapper.setProps({ locked: true });
    const song = wrapper.get(SONG);

    expect(song.attributes("tabindex")).toBeUndefined();
    expect(song.attributes("role")).toBeUndefined();
    expect(wrapper.find(AFTER_SONG).exists()).toBe(true);
    expect(song.text()).toContain(
      "providers.music_quiz.timeline_locked_in · providers.music_quiz.timeline_place_between_years:1996,2015",
    );

    await song.trigger("keydown", { key: "ArrowDown" });
    await song.trigger("keydown", { key: "Enter" });
    expect(wrapper.emitted()).not.toHaveProperty("update:position");
    expect(wrapper.emitted()).not.toHaveProperty("lock");
  });

  it("closes the spaces when the answer is locked", async () => {
    const wrapper = mountPlace();
    await openSpaces(wrapper);

    await wrapper.setProps({ locked: true });
    // the spaces stay closed, not just hidden while locked
    await wrapper.setProps({ locked: false });

    expect(wrapper.findAll(SPACE)).toHaveLength(0);
    expect(wrapper.get(SONG).attributes("aria-expanded")).toBe("false");
  });

  it("closes the spaces when a new round brings another timeline", async () => {
    const wrapper = mountPlace();
    await openSpaces(wrapper);

    await wrapper.setProps({
      entries: [...ENTRIES, entry("c", 2020)],
    });

    expect(wrapper.findAll(SPACE)).toHaveLength(0);
  });

  it("keeps the spaces open when a game update resends the same timeline", async () => {
    const wrapper = mountPlace();
    await openSpaces(wrapper);

    // every game update replaces the array with equal entries
    await wrapper.setProps({ entries: ENTRIES.map((item) => ({ ...item })) });

    expect(wrapper.findAll(SPACE)).toHaveLength(ENTRIES.length + 1);
    expect(wrapper.get(SONG).attributes("aria-expanded")).toBe("true");
  });

  it("scrolls along at the edge only once a press becomes a drag", async () => {
    const area = scrollArea();
    const wrapper = mountPlace({}, area);
    // without layout the press sits in the top edge zone
    await wrapper
      .get(SONG)
      .trigger("pointerdown", { ...POINTER, clientX: 0, clientY: 0 });
    await wait(100);
    expect(area.scrollTop).toBe(500);

    window.dispatchEvent(
      new PointerEvent("pointermove", { ...POINTER, clientX: 0, clientY: 30 }),
    );
    await wait(100);
    expect(area.scrollTop).toBeLessThan(500);

    window.dispatchEvent(new PointerEvent("pointerup", POINTER));
    await flushPromises();
  });

  it("drops the song where it is over the list on release, after a scroll", async () => {
    const wrapper = mountPlace();
    await dragSongTo(wrapper, 30);
    expect(
      wrapper.findAll('[data-testid="timeline-gap"]')[2]!.classes(),
    ).toContain("h-(--timeline-song-height)");

    // the list scrolls down under the still pointer: it's above the songs now
    const list = wrapper.get('[data-testid="timeline-drag"]').element;
    list.getBoundingClientRect = () => new DOMRect(0, 60, 0, 0);
    window.dispatchEvent(
      new PointerEvent("pointerup", { ...POINTER, clientX: 0, clientY: 30 }),
    );

    await vi.waitFor(
      () => expect(wrapper.emitted("update:position")).toEqual([[0]]),
      { timeout: 2000 },
    );
  });

  it("takes over a glide still running when a new drag starts", async () => {
    const wrapper = mountPlace({ position: 1 });
    const card = wrapper.get(SONG).element.parentElement!;
    // the card is shown 40px below its resting place until the glide stops
    let shownTop = 40;
    card.getBoundingClientRect = () => new DOMRect(0, shownTop, 0, 0);
    const glide = {
      cancel: vi.fn(() => {
        shownTop = 0;
      }),
    };
    card.getAnimations = () => [glide as unknown as Animation];

    await wrapper
      .get(SONG)
      .trigger("pointerdown", { ...POINTER, clientX: 0, clientY: 50 });

    expect(glide.cancel).toHaveBeenCalled();
    expect(card.style.transform).toContain("translate(0.00px,40.00px)");

    window.dispatchEvent(new PointerEvent("pointercancel", POINTER));
    await vi.waitFor(() => expect(card.dataset.dragging).toBeUndefined());
  });

  it("stops a drag when the list goes away mid-drag", async () => {
    const area = scrollArea();
    const wrapper = mountPlace({}, area);
    await dragSongTo(wrapper, 30);

    wrapper.unmount();
    const scrolled = area.scrollTop;
    // the finger is still down, near the top edge
    await wait(100);
    expect(area.scrollTop).toBe(scrolled);

    window.dispatchEvent(new PointerEvent("pointerup", POINTER));
    await wait(100);
    expect(wrapper.emitted()).not.toHaveProperty("update:position");
  });

  it("drops nothing when a new round starts while the song is landing", async () => {
    const wrapper = mountPlace();
    await dragSongTo(wrapper, 30);
    window.dispatchEvent(new PointerEvent("pointerup", POINTER));

    await wrapper.setProps({ entries: [...ENTRIES, entry("c", 2020)] });
    await wait(100);

    expect(wrapper.emitted()).not.toHaveProperty("update:position");
    expect(
      wrapper.get(SONG).element.parentElement!.dataset.dragging,
    ).toBeUndefined();
  });

  it("still drops nothing on a new round after a press while the song lands", async () => {
    const wrapper = mountPlace();
    await dragSongTo(wrapper, 30);
    window.dispatchEvent(new PointerEvent("pointerup", POINTER));
    await wrapper
      .get(SONG)
      .trigger("pointerdown", { ...POINTER, clientX: 0, clientY: 0 });

    await wrapper.setProps({ entries: [...ENTRIES, entry("c", 2020)] });
    await wait(100);

    expect(wrapper.emitted()).not.toHaveProperty("update:position");
  });

  it.each([
    {
      name: "pointercancel",
      dispatch: () =>
        window.dispatchEvent(new PointerEvent("pointercancel", POINTER)),
    },
    { name: "blur", dispatch: () => window.dispatchEvent(new Event("blur")) },
    {
      name: "lostpointercapture",
      dispatch: (card: HTMLElement) =>
        card.dispatchEvent(new PointerEvent("lostpointercapture", POINTER)),
    },
  ])(
    "puts the song back when the drag ends with $name",
    async ({ dispatch }) => {
      const wrapper = mountPlace();
      const card = wrapper.get(SONG).element.parentElement!;
      await dragSongTo(wrapper, 30);

      dispatch(card);
      await vi.waitFor(() => expect(card.dataset.dragging).toBeUndefined());

      expect(wrapper.emitted()).not.toHaveProperty("update:position");
      expect(rowKinds(wrapper)).toEqual(["song", "entry", "entry", "end"]);
    },
  );

  it("names the place a placed song sits in", () => {
    const wrapper = mountPlace({ position: 1 });

    expect(wrapper.get(SONG).text()).toContain(
      "providers.music_quiz.timeline_place_between_years:1996,2015",
    );
    expect(wrapper.get(SONG).attributes("aria-label")).toBe(
      "providers.music_quiz.timeline_drag_song: providers.music_quiz.timeline_place_between_years:1996,2015",
    );
  });
});

function mountPlace(
  props: Partial<{
    entries: MusicQuizTimelineEntry[];
    position: number | null;
    locked: boolean;
    disabled: boolean;
  }> = {},
  attachTo: HTMLElement = document.body,
) {
  return mount(TimelineDragPlace, {
    props: {
      entries: ENTRIES,
      position: null,
      locked: false,
      disabled: false,
      ...props,
    },
    slots: { "after-song": '<div data-testid="after-song" />' },
    attachTo,
  });
}

/** A scrollable box around the list, like the stage's scroll area. */
function scrollArea() {
  const element = document.createElement("div");
  element.style.overflowY = "auto";
  Object.defineProperty(element, "scrollHeight", { value: 2000 });
  Object.defineProperty(element, "clientHeight", { value: 500 });
  element.scrollTop = 500;
  document.body.appendChild(element);
  return element;
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Presses the song and drags it to `clientY` (no layout: every song's middle is 0). */
async function dragSongTo(wrapper: PlaceWrapper, clientY: number) {
  await wrapper
    .get(SONG)
    .trigger("pointerdown", { ...POINTER, clientX: 0, clientY: 0 });
  window.dispatchEvent(
    new PointerEvent("pointermove", { ...POINTER, clientX: 0, clientY }),
  );
  await nextTick();
}

type PlaceWrapper = ReturnType<typeof mountPlace>;

function rowKinds(wrapper: PlaceWrapper) {
  return wrapper.findAll("li").map((row) => row.attributes("data-row"));
}

/** A press that doesn't move: a tap, not a drag (no layout needed). */
async function tapSong(wrapper: PlaceWrapper) {
  const pointer = { button: 0, isPrimary: true, pointerId: 1 };
  await wrapper.get(SONG).trigger("pointerdown", pointer);
  window.dispatchEvent(new PointerEvent("pointerup", pointer));
  await flushPromises();
}

async function openSpaces(wrapper: PlaceWrapper) {
  await wrapper.get(SONG).trigger("keydown", { key: "Enter" });
  await flushPromises();
  expect(wrapper.findAll(SPACE).length).toBeGreaterThan(0);
}
