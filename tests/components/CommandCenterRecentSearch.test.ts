import CommandCenterRecentSearch from "@/components/CommandCenterRecentSearch.vue";
import { Command, CommandGroup } from "@/components/ui/command";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

type Point = [x: number, y: number];

function mountRow({ isTouch = false } = {}) {
  const wrapper = mount({
    components: { Command, CommandGroup, CommandCenterRecentSearch },
    data: () => ({ isTouch }),
    template: `<Command><CommandGroup>
      <CommandCenterRecentSearch term="queen" :is-touch="isTouch" />
    </CommandGroup></Command>`,
  });
  const component = wrapper.getComponent(CommandCenterRecentSearch);
  const row = wrapper.get<HTMLElement>('[role="option"]');
  const slider = row.element.parentElement!;

  /** Send the row a touch event and say whether it was prevented. */
  async function touch(type: string, ...points: Point[]) {
    const event = new TouchEvent(type, {
      // only the coordinates are read, so plain objects stand in for a Touch
      touches: points.map(([clientX, clientY]) => ({
        clientX,
        clientY,
      })) as unknown as Touch[],
      bubbles: true,
      cancelable: true,
    });
    row.element.dispatchEvent(event);
    await nextTick();
    return event.defaultPrevented;
  }

  /** Put a finger on the row and move it along the points. */
  async function drag(start: Point, ...moves: Point[]) {
    await touch("touchstart", start);
    for (const point of moves) await touch("touchmove", point);
  }

  return { component, row, slider, touch, drag };
}

describe("CommandCenterRecentSearch", () => {
  it("removes with the button and opens with a click on the row", async () => {
    const { component, row, touch, drag } = mountRow();

    await component
      .get('button[aria-label="recent_search_remove_shortcut"]')
      .trigger("click");
    expect(component.emitted("remove")).toHaveLength(1);
    expect(component.emitted("select")).toBeUndefined();

    // a prevented tap would never become the click
    await drag([300, 100], [297, 102]);
    expect(await touch("touchend")).toBe(false);
    await row.trigger("click");
    expect(component.emitted("select")).toHaveLength(1);
    expect(component.emitted("remove")).toHaveLength(1);
  });

  it("gives screen readers the button beside the option, and its key with the option", () => {
    const { component, row } = mountRow();
    const button = component.get("button");

    expect(row.element.contains(button.element)).toBe(false);
    expect(row.attributes("aria-describedby")).toBe(button.attributes("id"));
  });

  it("removes with a tap on the button, not with a short swipe from it", async () => {
    const { component, drag } = mountRow({ isTouch: true });
    const button = component.get('button[aria-label="recent_search_remove"]');
    // nothing is highlighted for a finger, so the button can not wait for that
    expect(button.classes()).not.toContain("invisible");

    await drag([300, 100], [200, 100]);
    await button.trigger("touchend");
    expect(component.emitted("remove")).toBeUndefined();

    await drag([300, 100], [297, 102]);
    const lift = new TouchEvent("touchend", {
      bubbles: true,
      cancelable: true,
    });
    button.element.dispatchEvent(lift);
    expect(component.emitted("remove")).toHaveLength(1);
    // the click would land on the row and open the search
    expect(lift.defaultPrevented).toBe(true);
  });

  it("follows a far swipe to the left and removes on letting go", async () => {
    const { component, slider, touch, drag } = mountRow();

    await drag([300, 100], [280, 100]);
    expect(slider.style.transform).toBe("translateX(-8px)");

    // by now the thumb has drifted further down than it moved sideways
    await touch("touchmove", [190, 260]);
    expect(slider.style.transform).toBe("translateX(-98px)");
    expect(component.emitted("remove")).toBeUndefined();

    expect(await touch("touchend")).toBe(true);
    expect(component.emitted("remove")).toHaveLength(1);
  });

  it.each<{ gesture: string; moves: Point[]; end: string }>([
    { gesture: "a short swipe left", moves: [[200, 100]], end: "touchend" },
    { gesture: "a swipe right", moves: [[500, 100]], end: "touchend" },
    {
      gesture: "a vertical drag that later goes left",
      moves: [
        [300, 120],
        [100, 120],
      ],
      end: "touchend",
    },
    { gesture: "a cancelled swipe", moves: [[100, 100]], end: "touchcancel" },
  ])("keeps the search after $gesture", async ({ moves, end }) => {
    const { component, slider, touch, drag } = mountRow();

    await drag([300, 100], ...moves);
    await touch(end);

    expect(component.emitted("remove")).toBeUndefined();
    expect(slider.style.transform).toBe("");
  });
});
