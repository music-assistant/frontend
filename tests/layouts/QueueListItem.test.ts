import QueueListItem from "@/layouts/default/PlayerOSD/QueueListItem.vue";
import TouchEvents from "@/plugins/touchEvents";
import { $t } from "@/plugins/i18n";
import type { QueueItem } from "@/plugins/api/interfaces";
import { audiobook } from "../fixtures/audiobook";
import { queueItem } from "../fixtures/queueItem";
import { track } from "../fixtures/track";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("@/plugins/router", () => ({ default: { push: vi.fn() } }));
vi.mock("@/plugins/api", () => {
  const api = { subscribe: vi.fn(() => () => {}), providers: {}, players: {} };
  return { api, default: api };
});
vi.mock("@/plugins/store", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return { store: reactive({ activePlayer: undefined, isTouchscreen: true }) };
});
vi.mock("@/composables/useActiveTrackWaveform", async () => {
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  return { useActiveTrackWaveform: () => ({ waveformBins: ref(null) }) };
});

const item = {
  queue_item_id: "qi1",
  queue_id: "q1",
  name: "Some song",
  duration: 200,
  available: true,
  media_item: undefined,
  extra_attributes: {},
} as unknown as QueueItem;

function touchStart(target: Element): Event {
  const evt = new Event("touchstart", { bubbles: true, cancelable: true });
  const touch = { clientX: 10, clientY: 10, target };
  Object.assign(evt, { touches: [touch], changedTouches: [touch] });
  return evt;
}

function mountItem(queueItemProp: QueueItem = item) {
  return mount(QueueListItem, {
    props: { item: queueItemProp, state: "upcoming" },
    global: {
      plugins: [TouchEvents],
      stubs: {
        MediaItemThumb: true,
        MarqueeText: { template: "<div><slot /></div>" },
        MiniEqualizer: true,
        NowPlayingBadge: true,
        PartyPlayerBadge: true,
      },
    },
  });
}

describe("QueueListItem long-press", () => {
  beforeAll(() => {
    // v-hold only binds touch events when the browser reports touch support
    (window as unknown as { ontouchstart: null }).ontouchstart = null;
  });
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("opens the menu when holding the row", () => {
    const wrapper = mountItem();
    const title = wrapper.find(".qitem__title").element;

    title.dispatchEvent(touchStart(title));
    vi.advanceTimersByTime(600);

    expect(wrapper.emitted("menu")).toHaveLength(1);
  });

  it("starts a drag without opening the menu when holding the grip", () => {
    const wrapper = mountItem();
    const grip = wrapper.find(".qitem__grip").element;

    grip.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        pointerType: "touch",
      }),
    );
    grip.dispatchEvent(touchStart(grip));
    vi.advanceTimersByTime(600);

    expect(wrapper.emitted("dragstart")).toHaveLength(1);
    expect(wrapper.emitted("menu")).toBeUndefined();
  });

  it("does not open the menu on a contextmenu event from the grip", async () => {
    const wrapper = mountItem();

    await wrapper.find(".qitem__grip").trigger("contextmenu");

    expect(wrapper.emitted("menu")).toBeUndefined();
  });
});

describe("QueueListItem buffered info", () => {
  it("shows the explanation when the info icon is tapped", async () => {
    const wrapper = mount(QueueListItem, {
      attachTo: document.body,
      props: { item, state: "buffered" },
      global: {
        plugins: [TouchEvents],
        stubs: { MediaItemThumb: true, MarqueeText: true, MiniEqualizer: true },
      },
    });

    await wrapper.get("[data-info-trigger]").trigger("click");
    await nextTick();

    const content = document.body.querySelector(
      '[data-slot="popover-content"]',
    );
    expect(content?.textContent).toContain($t("queue_buffered_explanation"));
    expect(wrapper.emitted("click")).toBeUndefined();
    wrapper.unmount();
  });
});

describe("QueueListItem title", () => {
  it("shows the track version after the name", () => {
    const wrapper = mountItem(
      queueItem({
        media_item: track({ name: "Some song", version: "Live" }),
      }),
    );

    expect(wrapper.find(".qitem__title").text()).toBe("Some song (Live)");
  });

  it("shows the subtitle of an audiobook behind its title", () => {
    const wrapper = mountItem(
      queueItem({
        media_item: audiobook({ name: "Saga", subtitle: "Part 1" }),
      }),
    );

    expect(wrapper.find(".qitem__title").text()).toBe("Saga | Part 1");
  });

  it("shows only the name when the track has no version", () => {
    const wrapper = mountItem(
      queueItem({ media_item: track({ name: "Some song" }) }),
    );

    expect(wrapper.find(".qitem__title").text()).toBe("Some song");
  });
});
