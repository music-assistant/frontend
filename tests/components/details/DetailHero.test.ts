import DetailHero from "@/components/details/DetailHero.vue";
import Toolbar from "@/components/Toolbar.vue";
import {
  MediaType,
  type MediaCollection,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { getContextMenuItems } from "@/layouts/default/ItemContextMenu.vue";
import { track } from "../../fixtures/track";

// the entries providers add, as reactive as the providers they come from
const { declared } = await vi.hoisted(async () => {
  const { reactive } = await import("vue");
  return { declared: reactive({ labels: [] as string[] }) };
});

vi.mock("@/plugins/breakpoint", () => ({ isPhoneSizedScreen: () => true }));
vi.mock("@/layouts/default/ItemContextMenu.vue", () => ({
  getContextMenuItems: vi.fn(async () => [{ label: "show_info" }]),
  getDeclaredContextMenuItems: () =>
    declared.labels.map((label) => ({ label })),
}));
vi.mock("@/composables/userPreferences", () => ({
  useUserPreferences: () => ({ getPreference: () => ref([]) }),
}));
vi.mock("@/composables/useEscapeBack", () => ({ useEscapeBack: vi.fn() }));
vi.mock("vue-router", () => ({ useRouter: () => ({ back: vi.fn() }) }));
vi.mock("@/components/Toolbar.vue", () => ({
  default: { props: ["menuItems"], template: "<div />" },
}));
// only the item named "With art" has artwork of its own
vi.mock("@/helpers/utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/helpers/utils")>()),
  getImageThumbForItem: (item?: { name?: string }) =>
    item?.name === "With art" ? "cover.jpg" : undefined,
}));

/** Stands in for the browser's observer, so a test can say what is in view. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  targets: Element[] = [];
  constructor(
    public callback: IntersectionObserverCallback,
    public options: IntersectionObserverInit = {},
  ) {
    FakeIntersectionObserver.instances.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {}
  /** Reports the observed element as scrolled into or out of view. */
  report(isIntersecting: boolean) {
    const entries = this.targets.map(
      (target) => ({ target, isIntersecting }) as IntersectionObserverEntry,
    );
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

const observing = (matches: (target: Element) => boolean) =>
  FakeIntersectionObserver.instances.find((observer) =>
    observer.targets.some(matches),
  )!;

async function mountHero() {
  // the page scroller the title is measured against
  const scroller = document.createElement("div");
  scroller.className = "content-section";
  document.body.appendChild(scroller);
  const wrapper = mount(DetailHero, {
    props: { item: track({ name: "Happy Hits" }) },
    slots: { title: "<h1>Happy Hits</h1>" },
    attachTo: scroller,
    global: { mocks: { $t: (key: string) => key } },
  });
  await flushPromises();
  return { wrapper, scroller };
}

const pinnedBar = () =>
  document.querySelector<HTMLElement>(".content-section .fixed");
const pinnedTitle = () =>
  [...(pinnedBar()?.querySelectorAll("button") ?? [])].find(
    (button) => button.textContent?.trim() === "Happy Hits",
  );

describe("DetailHero pinned bar", () => {
  beforeEach(() => {
    FakeIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("pins the bar once the hero's toolbar scrolls away", async () => {
    const { wrapper } = await mountHero();
    expect(pinnedBar()).toBeNull();

    observing((t) => t.tagName !== "H1").report(false);
    await wrapper.vm.$nextTick();
    expect(pinnedBar()).not.toBeNull();

    observing((t) => t.tagName !== "H1").report(true);
    await wrapper.vm.$nextTick();
    expect(pinnedBar()).toBeNull();
  });

  it("measures the title against the page scroller, below the bar", async () => {
    const { scroller } = await mountHero();
    const titleObserver = observing((t) => t.tagName === "H1");
    expect(titleObserver.options.root).toBe(scroller);
    expect(titleObserver.options.rootMargin).toBe("-56px 0px 0px 0px");
  });

  it("shows the name in the bar once the title is under it", async () => {
    const { wrapper } = await mountHero();
    observing((t) => t.tagName !== "H1").report(false);
    await wrapper.vm.$nextTick();
    expect(pinnedTitle()?.inert).toBe(true);

    observing((t) => t.tagName === "H1").report(false);
    await wrapper.vm.$nextTick();
    expect(pinnedTitle()?.inert).toBe(false);
  });
});

describe("DetailHero backdrop", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const backdropOf = (props: Record<string, unknown>) =>
    mount(DetailHero, {
      props: { item: track(), backdrop: "fanart.jpg", ...props },
      global: { mocks: { $t: (key: string) => key } },
    }).get(".detail-hero__backdrop");

  it("softens a picture when asked", () => {
    expect(backdropOf({ softenBackdrop: true }).classes()).toContain(
      "blur-[6px]",
    );
    expect(backdropOf({}).classes()).not.toContain("blur-[6px]");
  });

  it("keeps the heavy blur alone for art that only stands in", () => {
    const backdrop = backdropOf({ softenBackdrop: true, blurBackdrop: true });
    expect(backdrop.classes()).toContain("detail-hero__backdrop--blurred");
    expect(backdrop.classes()).not.toContain("blur-[6px]");
  });
});

describe("DetailHero on a phone", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const heroFor = (item: MediaItemType) =>
    mount(DetailHero, {
      props: { item, backdrop: "fanart.jpg" },
      slots: { cover: '<img class="hero-cover" />' },
      global: { mocks: { $t: (key: string) => key } },
    });

  it("lays the item's own artwork across the top, in place of its cover", () => {
    const hero = heroFor(track({ name: "With art" }));
    const backdrop = hero.get(".detail-hero__backdrop");

    expect(backdrop.attributes("style")).toContain("cover.jpg");
    expect(backdrop.classes()).toContain("aspect-square");
    // the cover is mounted in the wrapper the artwork layout hides
    expect(hero.find(".detail-hero-cover .hero-cover").exists()).toBe(true);
    expect(hero.get(".detail-hero__main").classes()).toContain(
      "[&_.detail-hero-cover]:hidden",
    );
  });

  it("keeps its buttons in place, in front of what scrolls under them", () => {
    const hero = heroFor(track());

    expect(hero.getComponent(Toolbar).classes()).toEqual(
      expect.arrayContaining(["sticky", "top-0", "z-10"]),
    );
    // hidden overflow would make the hero the scroller they stick to
    expect(hero.classes()).toContain("overflow-clip");
  });

  it.each([
    ["an item without artwork", track({ name: "No art" })],
    // its images are the covers of the stack it shows in place of artwork
    [
      "a collection",
      {
        media_type: MediaType.COLLECTION,
        name: "With art",
        items: [],
      } as unknown as MediaCollection<MediaItemType>,
    ],
  ])("keeps the usual backdrop for %s", (_, item) => {
    const hero = heroFor(item);
    const backdrop = hero.get(".detail-hero__backdrop");

    expect(backdrop.attributes("style")).toContain("fanart.jpg");
    expect(backdrop.classes()).not.toContain("aspect-square");
    expect(hero.get(".detail-hero__main").classes()).not.toContain(
      "[&_.detail-hero-cover]:hidden",
    );
  });
});

describe("DetailHero menu", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  const menuLabels = (wrapper: ReturnType<typeof mount>) =>
    (
      wrapper.findComponent(Toolbar).props("menuItems") as Array<{
        label: string;
      }>
    ).map((item) => item.label);

  it("follows the entries providers add, without building the menu again", async () => {
    declared.labels = [];
    vi.mocked(getContextMenuItems).mockClear();
    const wrapper = mount(DetailHero, {
      props: { item: track({ name: "Happy Hits" }) },
      global: { mocks: { $t: (key: string) => key } },
    });
    await flushPromises();
    expect(menuLabels(wrapper)).toEqual(["show_info", "edit_rows"]);

    declared.labels = ["provider_menu_action/demo/ask"];
    await nextTick();

    expect(menuLabels(wrapper)).toEqual([
      "show_info",
      "provider_menu_action/demo/ask",
      "edit_rows",
    ]);
    expect(getContextMenuItems).toHaveBeenCalledTimes(1);
  });

  it("adds Edit rows once the page becomes editable", async () => {
    const wrapper = mount(DetailHero, {
      props: { item: track({ name: "Happy Hits" }), editableRows: false },
      global: { mocks: { $t: (key: string) => key } },
    });
    await flushPromises();
    expect(menuLabels(wrapper)).not.toContain("edit_rows");

    await wrapper.setProps({ editableRows: true });
    await flushPromises();
    expect(menuLabels(wrapper)).toContain("edit_rows");
  });
});
