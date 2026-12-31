import { useSlideNavigation } from "@/composables/useSlideNavigation";
import { afterEach, describe, expect, it } from "vitest";
import { effectScope, nextTick, ref, type EffectScope } from "vue";

const SLIDES = 3;
const scopes: EffectScope[] = [];

function setup() {
  const element = document.createElement("div");
  document.body.append(element);
  const scope = effectScope();
  scopes.push(scope);
  const navigation = scope.run(() =>
    useSlideNavigation(SLIDES, ref<HTMLElement>(element)),
  )!;
  return { element, navigation };
}

const key = (name: string) =>
  new KeyboardEvent("keydown", { key: name, cancelable: true });

// only the coordinates are read, so a plain object stands in for a Touch
const touches = (x: number) =>
  [{ clientX: x, clientY: 100 }] as unknown as Touch[];

function swipe(element: HTMLElement, fromX: number, toX: number) {
  element.dispatchEvent(
    new TouchEvent("touchstart", { touches: touches(fromX) }),
  );
  element.dispatchEvent(new TouchEvent("touchmove", { touches: touches(toX) }));
  element.dispatchEvent(new TouchEvent("touchend"));
}

afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop());
  document.body.replaceChildren();
});

describe("useSlideNavigation", () => {
  it("steps forward and back without wrapping around", () => {
    const { navigation } = setup();
    const { index, isFirst, isLast, next, previous } = navigation;

    previous();
    expect(index.value).toBe(0);
    expect(isFirst.value).toBe(true);

    next();
    next();
    next();
    expect(index.value).toBe(SLIDES - 1);
    expect(isLast.value).toBe(true);

    previous();
    expect(index.value).toBe(1);
    expect(isFirst.value || isLast.value).toBe(false);
  });

  it("goes to a slide within the range", () => {
    const { index, goTo } = setup().navigation;

    goTo(2);
    expect(index.value).toBe(2);
    goTo(9);
    expect(index.value).toBe(SLIDES - 1);
    goTo(-1);
    expect(index.value).toBe(0);
  });

  it("follows the arrow keys and leaves other keys alone", () => {
    const { index, onKeydown } = setup().navigation;

    const right = key("ArrowRight");
    onKeydown(right);
    expect(index.value).toBe(1);
    expect(right.defaultPrevented).toBe(true);

    onKeydown(key("ArrowLeft"));
    onKeydown(key("ArrowLeft"));
    expect(index.value).toBe(0);

    const enter = key("Enter");
    onKeydown(enter);
    expect(index.value).toBe(0);
    expect(enter.defaultPrevented).toBe(false);
  });

  it("moves to the next slide on a swipe left and back on a swipe right", async () => {
    const { element, navigation } = setup();
    await nextTick();

    swipe(element, 300, 100);
    expect(navigation.index.value).toBe(1);

    swipe(element, 100, 300);
    swipe(element, 100, 300);
    expect(navigation.index.value).toBe(0);
  });
});
