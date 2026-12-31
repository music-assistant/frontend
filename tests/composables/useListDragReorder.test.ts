import { useListDragReorder } from "@/composables/useListDragReorder";
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, ref } from "vue";

const ROW_HEIGHT = 50;
const mounted: { unmount: () => void }[] = [];

function setup(
  commitsInPlace?: (source: number) => boolean,
  coveredTop?: () => number,
) {
  const onCommit = vi.fn();
  let drag!: ReturnType<typeof useListDragReorder>;
  const wrapper = mount(
    defineComponent({
      setup() {
        const listEl = ref<HTMLElement | null>(null);
        drag = useListDragReorder({
          listEl,
          count: () => 3,
          onCommit,
          commitsInPlace,
          coveredTop,
          rowBox: (index) =>
            index >= 0 && index < 3
              ? { top: index * ROW_HEIGHT, height: ROW_HEIGHT }
              : undefined,
        });
        return { listEl };
      },
      template: '<div ref="listEl"><button id="row">row</button></div>',
    }),
    { attachTo: document.body },
  );
  mounted.push(wrapper);
  return { drag, onCommit, row: wrapper.find("#row").element as HTMLElement };
}

const pointer = (type: string, x: number, y: number) =>
  new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true });

function press(
  drag: ReturnType<typeof useListDragReorder>,
  x: number,
  y: number,
) {
  const evt = pointer("pointerdown", x, y) as PointerEvent;
  Object.defineProperty(evt, "pointerType", { value: "mouse" });
  drag.startItemDrag(evt, 0);
}

describe("useListDragReorder", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.removeAttribute("style");
    mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  });

  it("commits a drag back to its start for a row that commits in place", () => {
    const { drag, onCommit } = setup(() => true);

    press(drag, 10, 10);
    window.dispatchEvent(pointer("pointermove", 60, 12));
    window.dispatchEvent(pointer("pointerup", 60, 12));

    expect(onCommit).toHaveBeenCalledWith(0, 0);
  });

  it("does not commit a press that never moved", () => {
    const { drag, onCommit } = setup(() => true);

    press(drag, 10, 10);
    window.dispatchEvent(pointer("pointerup", 11, 10));

    expect(onCommit).not.toHaveBeenCalled();
  });

  it("swallows the click that ends a drag which moved", () => {
    const { drag, row } = setup();
    const onClick = vi.fn();
    row.addEventListener("click", onClick);

    press(drag, 10, 10);
    window.dispatchEvent(pointer("pointermove", 60, 12));
    window.dispatchEvent(pointer("pointerup", 60, 12));
    row.click();

    expect(onClick).not.toHaveBeenCalled();
  });

  it("lets a press that did not move click as usual", () => {
    const { drag, row } = setup();
    const onClick = vi.fn();
    row.addEventListener("click", onClick);

    press(drag, 10, 10);
    window.dispatchEvent(pointer("pointerup", 11, 10));
    row.click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  describe("auto-scroll", () => {
    // a scroller of 600px whose top 112px sit behind pinned headers
    function setupScroller(pressY: number) {
      const frames: FrameRequestCallback[] = [];
      vi.spyOn(window, "requestAnimationFrame").mockImplementation((frame) =>
        frames.push(frame),
      );
      const scroller = document.body;
      scroller.style.overflowY = "auto";
      vi.spyOn(scroller, "scrollHeight", "get").mockReturnValue(2000);
      vi.spyOn(scroller, "clientHeight", "get").mockReturnValue(600);
      vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 0, 400, 600),
      );
      const { drag } = setup(undefined, () => 112);
      press(drag, 10, pressY);
      return (y: number) => {
        scroller.scrollTop = 1000;
        window.dispatchEvent(pointer("pointermove", 10, y));
        frames.pop()!(0);
        return scroller.scrollTop - 1000;
      };
    }

    it("scrolls up just below a pinned header, and no faster over it", () => {
      const scrolledAt = setupScroller(300);

      expect(scrolledAt(170)).toBe(0);
      expect(scrolledAt(160)).toBe(-2);
      expect(scrolledAt(5)).toBe(-12);
    });

    it("only scrolls towards the edge the row is dragged to", () => {
      const fromTop = setupScroller(130);
      expect(fromTop(135)).toBe(0);
      expect(fromTop(125)).toBeLessThan(0);
      window.dispatchEvent(pointer("pointercancel", 10, 125));

      const fromBottom = setupScroller(580);
      expect(fromBottom(575)).toBe(0);
      expect(fromBottom(585)).toBeGreaterThan(0);
    });
  });

  it("does not swallow a later click", async () => {
    const { drag, row } = setup();
    const onClick = vi.fn();
    row.addEventListener("click", onClick);

    press(drag, 10, 10);
    window.dispatchEvent(pointer("pointermove", 60, 12));
    window.dispatchEvent(pointer("pointerup", 60, 12));
    await new Promise((resolve) => setTimeout(resolve));
    row.click();

    expect(onClick).toHaveBeenCalledOnce();
  });
});
