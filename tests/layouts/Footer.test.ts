import Footer from "@/layouts/default/Footer.vue";
import { store as storeModule } from "@/plugins/store";
import { type VueWrapper, mount } from "@vue/test-utils";
import { unrefElement } from "@vueuse/core";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { measured, playerBarHeight } = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return {
    measured: { target: undefined as unknown, options: undefined as unknown },
    playerBarHeight: ref(0),
  };
});

vi.mock("@vueuse/core", async () => {
  const actual =
    await vi.importActual<typeof import("@vueuse/core")>("@vueuse/core");
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  return {
    ...actual,
    useElementSize: (target: unknown, _initial: unknown, options: unknown) => {
      measured.target = target;
      measured.options = options;
      return { width: ref(0), height: playerBarHeight };
    },
  };
});

vi.mock("@/plugins/store", async () => {
  const { reactive } = await vi.importActual<typeof import("vue")>("vue");
  return {
    store: reactive({
      mobileLayout: false,
      showPlayersMenu: false,
      enabledPlugins: new Set<string>(),
    }),
  };
});

// the real store computes these; on the mock they are plain writable state
const store = storeModule as typeof storeModule & { mobileLayout: boolean };

const OVERLAY_HEIGHT = "--player-bar-overlay-height";
const OVERLAY_MARKER = "data-player-bar-overlay";
const MARKER = "data-player-bar";

function overlayHeight() {
  return document.documentElement.style.getPropertyValue(OVERLAY_HEIGHT);
}

function overlayMarked() {
  return document.documentElement.hasAttribute(OVERLAY_MARKER);
}

function clearOverlay() {
  document.documentElement.style.removeProperty(OVERLAY_HEIGHT);
  document.documentElement.removeAttribute(OVERLAY_MARKER);
  document.documentElement.removeAttribute(MARKER);
}

let wrapper: VueWrapper | undefined;

function mountFooter() {
  wrapper = mount(Footer, {
    global: { stubs: { BottomNavigation: true, Player: true } },
  });
  return wrapper;
}

describe("Footer", () => {
  beforeEach(() => {
    store.mobileLayout = false;
    playerBarHeight.value = 0;
    clearOverlay();
  });

  afterEach(() => {
    // the store is shared, so an instance left mounted would react to the next
    // test's state and republish the variable
    wrapper?.unmount();
    wrapper = undefined;
    clearOverlay();
  });

  it("publishes the floating player bar height so popouts can clear it", async () => {
    store.mobileLayout = true;
    playerBarHeight.value = 118.4;
    mountFooter();
    await nextTick();

    expect(overlayHeight()).toBe("119px");
    expect(overlayMarked()).toBe(true);
  });

  it("tracks the player bar as it resizes", async () => {
    store.mobileLayout = true;
    playerBarHeight.value = 118;
    mountFooter();
    await nextTick();

    playerBarHeight.value = 64;
    await nextTick();

    expect(overlayHeight()).toBe("64px");
  });

  it("leaves desktop popouts alone, as they sit above the player bar", async () => {
    // seeded so the assertions fail unless mounting actively clears them
    document.documentElement.style.setProperty(OVERLAY_HEIGHT, "118px");
    document.documentElement.setAttribute(OVERLAY_MARKER, "");
    playerBarHeight.value = 104;
    mountFooter();
    await nextTick();

    expect(overlayMarked()).toBe(false);
    expect(overlayHeight()).toBe("");
  });

  it("stops reserving room when the layout switches to desktop", async () => {
    store.mobileLayout = true;
    playerBarHeight.value = 118;
    mountFooter();
    await nextTick();

    store.mobileLayout = false;
    await nextTick();

    expect(overlayMarked()).toBe(false);
    expect(overlayHeight()).toBe("");
  });

  it("picks the player bar back up when the layout switches to mobile", async () => {
    playerBarHeight.value = 104;
    mountFooter();
    await nextTick();

    store.mobileLayout = true;
    await nextTick();
    playerBarHeight.value = 118;
    await nextTick();

    expect(overlayMarked()).toBe(true);
    expect(overlayHeight()).toBe("118px");
  });

  it("stops reserving room once the player bar is gone", async () => {
    store.mobileLayout = true;
    playerBarHeight.value = 118;
    mountFooter();
    await nextTick();

    wrapper?.unmount();
    wrapper = undefined;
    await nextTick();

    expect(overlayMarked()).toBe(false);
    expect(overlayHeight()).toBe("");
  });

  it.each([
    ["desktop", false],
    ["mobile", true],
  ])(
    "marks the player bar as on screen in the %s layout, so toasts clear it",
    async (_layout, mobileLayout) => {
      store.mobileLayout = mobileLayout;
      mountFooter();
      await nextTick();

      expect(document.documentElement.hasAttribute(MARKER)).toBe(true);

      wrapper?.unmount();
      wrapper = undefined;

      expect(document.documentElement.hasAttribute(MARKER)).toBe(false);
    },
  );

  it("measures the rendered player bar, borders included", () => {
    mountFooter();

    expect(unrefElement(measured.target as never)).toBe(
      wrapper?.find("footer").element,
    );
    expect(measured.options).toEqual({ box: "border-box" });
  });

  it("carries the id the popouts hang above only on desktop", async () => {
    mountFooter();
    expect(wrapper?.find("footer").attributes("id")).toBe("player-bar");

    store.mobileLayout = true;
    await nextTick();

    expect(wrapper?.find("footer").attributes("id")).toBeUndefined();
  });

  it("publishes the height the page keeps free for the bar", async () => {
    playerBarHeight.value = 104;
    mountFooter();
    playerBarHeight.value = 136;
    await nextTick();

    expect(
      document.documentElement.style.getPropertyValue(
        "--player-bar-measured-height",
      ),
    ).toBe("136px");
  });
});
