import ListItem from "@/components/ListItem.vue";
import TouchEvents from "@/plugins/touchEvents";
import { mount } from "@vue/test-utils";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createVuetify } from "vuetify";

function touchStart(target: Element): Event {
  const evt = new Event("touchstart", { bubbles: true, cancelable: true });
  const touch = { clientX: 10, clientY: 10, target };
  Object.assign(evt, { touches: [touch], changedTouches: [touch] });
  return evt;
}

function mountItem() {
  return mount(ListItem, {
    props: { title: "Some song" },
    global: { plugins: [createVuetify(), TouchEvents] },
  });
}

describe("ListItem long-press", () => {
  beforeAll(() => {
    // v-hold only binds touch events when the browser reports touch support
    (window as unknown as { ontouchstart: null }).ontouchstart = null;
  });
  afterAll(() => {
    delete (window as unknown as { ontouchstart?: null }).ontouchstart;
  });
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("opens the menu without also clicking the row", async () => {
    const wrapper = mountItem();
    const row = wrapper.element;

    row.dispatchEvent(touchStart(row));
    vi.advanceTimersByTime(600);
    await wrapper.trigger("click");

    expect(wrapper.emitted("menu")).toHaveLength(1);
    expect(wrapper.emitted("click")).toBeUndefined();
  });

  it("still clicks the row on a tap", async () => {
    const wrapper = mountItem();
    const row = wrapper.element;

    row.dispatchEvent(touchStart(row));
    vi.advanceTimersByTime(100);
    await wrapper.trigger("click");

    expect(wrapper.emitted("click")).toHaveLength(1);
    expect(wrapper.emitted("menu")).toBeUndefined();
  });
});
