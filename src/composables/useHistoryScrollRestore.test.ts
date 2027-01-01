import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, reactive, ref, type EffectScope } from "vue";
import { useHistoryScrollRestore } from "./useHistoryScrollRestore";

type Guard = (to: unknown, from: { fullPath: string }) => void;

const { routerMock, guards, historyMock } = vi.hoisted(() => ({
  routerMock: { options: { history: { state: { position: 1 } } } },
  guards: { leave: [] as Guard[] },
  historyMock: { returned: false },
}));

const route = reactive({ fullPath: "/artists/library/1" });

vi.mock("vue-router", () => ({
  useRoute: () => route,
  useRouter: () => routerMock,
  onBeforeRouteLeave: (guard: Guard) => guards.leave.push(guard),
  onBeforeRouteUpdate: vi.fn(),
}));
vi.mock("@/helpers/navigation", () => ({
  returnedByHistory: () => historyMock.returned,
}));

let resize: () => void = () => {};
class ResizeObserverMock {
  constructor(private callback: () => void) {}
  observe() {
    resize = this.callback;
  }
  disconnect() {
    if (resize === this.callback) resize = () => {};
  }
}

describe("useHistoryScrollRestore", () => {
  let scroller: HTMLDivElement;
  let scopes: EffectScope[] = [];

  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    scroller = document.createElement("div");
    scroller.className = "content-section";
    Object.defineProperty(scroller, "clientHeight", { value: 500 });
    document.body.appendChild(scroller);
    guards.leave = [];
    resize = () => {};
    historyMock.returned = false;
    routerMock.options.history.state.position = 1;
    route.fullPath = "/artists/library/1";
  });

  afterEach(() => {
    scopes.forEach((scope) => scope.stop());
    scopes = [];
    scroller.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function mount() {
    const scope = effectScope();
    scopes.push(scope);
    const restore = scope.run(() =>
      useHistoryScrollRestore(ref(document.createElement("section"))),
    )!;
    return { scope, restore };
  }

  function setContentHeight(height: number) {
    Object.defineProperty(scroller, "scrollHeight", {
      value: height,
      configurable: true,
    });
  }

  function leaveAt(top: number) {
    guards.leave = [];
    const { scope } = mount();
    scroller.scrollTop = top;
    guards.leave.forEach((guard) => guard({}, { fullPath: route.fullPath }));
    scope.stop();
    scroller.scrollTop = 0;
  }

  it("returns to the saved position once the content is tall enough", async () => {
    leaveAt(1200);
    historyMock.returned = true;
    setContentHeight(800);
    const { restore } = mount();
    await nextTick();

    resize();
    expect(scroller.scrollTop).toBe(0);

    setContentHeight(2000);
    resize();
    expect(scroller.scrollTop).toBe(1200);
    // an item that loads after the restore doesn't reset the page
    restore.startAtTop();
    expect(scroller.scrollTop).toBe(1200);
  });

  it("returns to the top of a page that was left there", async () => {
    leaveAt(0);
    historyMock.returned = true;
    setContentHeight(2000);
    // where the page the user comes back from was scrolled to
    scroller.scrollTop = 900;
    mount();
    await nextTick();

    resize();
    expect(scroller.scrollTop).toBe(0);
  });

  it("stays put when the page changes its own address after coming back", async () => {
    leaveAt(1200);
    historyMock.returned = true;
    setContentHeight(2000);
    mount();
    await nextTick();
    resize();

    scroller.scrollTop = 700;
    // e.g. a filter that is kept in the query
    route.fullPath = "/artists/library/1?genre_ids=3";
    await nextTick();
    resize();
    expect(scroller.scrollTop).toBe(700);
  });

  it("gives up when the user grabs the page before the content is tall enough", async () => {
    leaveAt(1200);
    historyMock.returned = true;
    setContentHeight(800);
    mount();
    await nextTick();

    scroller.dispatchEvent(new Event("pointerdown"));
    setContentHeight(2000);
    resize();
    expect(scroller.scrollTop).toBe(0);
  });

  it("gives up when the user presses a key while focus is outside the scroller", async () => {
    leaveAt(1200);
    historyMock.returned = true;
    setContentHeight(800);
    mount();
    await nextTick();

    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true }),
    );
    setContentHeight(2000);
    resize();
    expect(scroller.scrollTop).toBe(0);
  });

  it("leaves the page alone when the content never gets tall enough", async () => {
    vi.useFakeTimers();
    leaveAt(1200);
    historyMock.returned = true;
    setContentHeight(800);
    mount();
    await nextTick();

    vi.runAllTimers();
    expect(scroller.scrollTop).toBe(0);

    // the restore has given up, so content that grows later no longer moves the page
    setContentHeight(2000);
    resize();
    expect(scroller.scrollTop).toBe(0);
  });

  it("stops restoring once the view is gone", async () => {
    leaveAt(1200);
    historyMock.returned = true;
    setContentHeight(800);
    const { scope } = mount();
    await nextTick();

    scope.stop();
    setContentHeight(2000);
    resize();
    expect(scroller.scrollTop).toBe(0);
  });

  it("keeps correcting the position while rows above shrink after loading", async () => {
    leaveAt(1200);
    historyMock.returned = true;
    setContentHeight(2000);
    mount();
    await nextTick();

    resize();
    // scroll anchoring moves the page when a placeholder row shrinks
    scroller.scrollTop = 1100;
    setContentHeight(1900);
    resize();
    expect(scroller.scrollTop).toBe(1200);
  });

  it("keeps a separate position per visit to the same URL", async () => {
    leaveAt(1200);
    routerMock.options.history.state.position = 3;
    leaveAt(0);
    routerMock.options.history.state.position = 1;
    historyMock.returned = true;
    setContentHeight(2000);
    mount();
    await nextTick();

    resize();
    expect(scroller.scrollTop).toBe(1200);
  });

  it("leaves a fresh navigation alone", async () => {
    leaveAt(1200);
    historyMock.returned = false;
    setContentHeight(2000);
    const { restore } = mount();
    await nextTick();

    resize();
    expect(scroller.scrollTop).toBe(0);
    scroller.scrollTop = 300;
    restore.startAtTop();
    expect(scroller.scrollTop).toBe(0);
  });
});
