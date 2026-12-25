import { useCableDrag } from "@/composables/useCableDrag";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { withSetup } from "./withSetup";

const originalElementFromPoint = document.elementFromPoint;

function setup() {
  const container = document.createElement("div");
  const row = document.createElement("div");
  const handlers = { onDrop: vi.fn(), onLongPress: vi.fn() };
  const { result, wrapper } = withSetup(() =>
    useCableDrag(ref(container), handlers),
  );
  const press = (fromSearch = false, button = 0) =>
    result.press(
      {
        currentTarget: row,
        button,
        clientX: 0,
        clientY: 0,
      } as unknown as PointerEvent,
      "Rap",
      fromSearch,
    );
  return { ...result, press, handlers, wrapper };
}

const pointer = (type: string, x: number, y = 0) =>
  window.dispatchEvent(
    new PointerEvent(type, { clientX: x, clientY: y, bubbles: true }),
  );

describe("useCableDrag", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.elementFromPoint = originalElementFromPoint;
  });

  it("ignores movement below the threshold and leaves the click alone", () => {
    const { press, drag, consumeClick, handlers } = setup();

    press();
    pointer("pointermove", 3);
    pointer("pointerup", 3);

    expect(drag.value).toBeNull();
    expect(handlers.onDrop).not.toHaveBeenCalled();
    expect(consumeClick()).toBe(false);
  });

  it("drops on the node under the pointer and swallows one click", () => {
    const target = document.createElement("div");
    target.dataset.dropTarget = "center";
    document.elementFromPoint = () => target;
    const { press, drag, consumeClick, handlers } = setup();

    press();
    pointer("pointermove", 40);
    expect(drag.value).toMatchObject({ tag: "Rap", x2: 40 });
    pointer("pointerup", 40);

    expect(handlers.onDrop).toHaveBeenCalledWith(
      expect.objectContaining({ tag: "Rap" }),
      "center",
    );
    expect(drag.value).toBeNull();
    expect(consumeClick()).toBe(true);
    expect(consumeClick()).toBe(false);
  });

  it("opens the long press after holding still, but not for a search result", () => {
    const { press, handlers, consumeClick } = setup();

    press(true);
    vi.advanceTimersByTime(1000);
    expect(handlers.onLongPress).not.toHaveBeenCalled();
    pointer("pointerup", 0);

    press();
    vi.advanceTimersByTime(1000);
    expect(handlers.onLongPress).toHaveBeenCalledWith("Rap");
    expect(consumeClick()).toBe(true);
  });

  it("ignores other mouse buttons", () => {
    const { press, handlers } = setup();

    press(false, 2);
    vi.advanceTimersByTime(1000);

    expect(handlers.onLongPress).not.toHaveBeenCalled();
  });

  it("stops listening when its scope is disposed", () => {
    const { press, wrapper, handlers, drag } = setup();

    press();
    wrapper.unmount();
    pointer("pointermove", 40);
    vi.advanceTimersByTime(1000);

    expect(drag.value).toBeNull();
    expect(handlers.onLongPress).not.toHaveBeenCalled();
  });
});
