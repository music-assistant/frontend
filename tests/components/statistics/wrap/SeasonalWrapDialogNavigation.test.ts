import SeasonalWrapDialog from "@/components/statistics/wrap/SeasonalWrapDialog.vue";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { i18n } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import { seasonalWrap } from "../../../fixtures/seasonalWrap";

const { api } = vi.hoisted(() => ({
  api: { state: { value: "initialized" }, getSeasonalWrap: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({
  default: api,
  ConnectionState: { INITIALIZED: "initialized" },
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => true },
}));

// three slides, so the navigation has a middle and two ends
vi.mock("@/components/statistics/wrap/wrapSlides", async () => {
  const { defineComponent, h } = await import("vue");
  const slide = defineComponent({
    props: { title: { type: String, required: true } },
    setup: (props) => () => h("p", props.title),
  });
  return {
    wrapSlides: () =>
      ["First", "Second", "Third"].map((title) => ({
        id: title,
        title,
        component: slide,
      })),
  };
});

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;
const { open, load } = useSeasonalWrap();
let router: Router;

beforeAll(async () => {
  api.getSeasonalWrap.mockResolvedValue(seasonalWrap());
  await load();
});

beforeEach(async () => {
  i18n.global.locale.value = "en_GB";
  router = createRouter({
    history: createMemoryHistory(),
    routes: ["/statistics", "/discover"].map((path) => ({
      path,
      component: { render: () => null },
    })),
  });
  await router.push("/statistics");
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
  open.value = false;
  store.dialogActive = false;
});

async function openDialog() {
  mount(SeasonalWrapDialog, {
    attachTo: document.body,
    global: { plugins: [router] },
  });
  open.value = true;
  await flushPromises();
  return document.querySelector<HTMLElement>(
    '[data-testid="seasonal-wrap-dialog"]',
  )!;
}

const shownSlide = (dialog: HTMLElement) =>
  [...dialog.querySelectorAll("section")].find(
    (slide) => !slide.hasAttribute("inert"),
  );
const announcement = (dialog: HTMLElement) =>
  dialog.querySelector('[aria-live="polite"]')?.textContent?.trim();
const button = (dialog: HTMLElement, label: string) =>
  dialog.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

async function press(dialog: HTMLElement, key: string) {
  dialog.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  await flushPromises();
}

async function click(element: HTMLElement) {
  element.click();
  await flushPromises();
}

describe("SeasonalWrapDialog navigation", () => {
  it("moves with the arrow keys and stops at both ends", async () => {
    const dialog = await openDialog();

    await press(dialog, "ArrowLeft");
    expect(shownSlide(dialog)?.textContent).toBe("First");

    await press(dialog, "ArrowRight");
    expect(shownSlide(dialog)?.textContent).toBe("Second");
    expect(announcement(dialog)).toBe("Slide 2 of 3: Second");

    await press(dialog, "ArrowRight");
    await press(dialog, "ArrowRight");
    expect(shownSlide(dialog)?.textContent).toBe("Third");
    expect(announcement(dialog)).toBe("Slide 3 of 3: Third");
  });

  it("hides the other slides from the focus and screen readers", async () => {
    const dialog = await openDialog();

    const hidden = [...dialog.querySelectorAll("section")].filter(
      (slide) => slide !== shownSlide(dialog),
    );
    expect(hidden).toHaveLength(2);
    expect(shownSlide(dialog)?.getAttribute("aria-hidden")).toBe("false");
    for (const slide of hidden) {
      expect(slide.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("moves with the previous and next buttons, disabled at the ends", async () => {
    const dialog = await openDialog();

    expect(button(dialog, "Previous slide").getAttribute("aria-disabled")).toBe(
      "true",
    );
    await click(button(dialog, "Next slide"));
    await click(button(dialog, "Next slide"));
    expect(shownSlide(dialog)?.textContent).toBe("Third");
    expect(button(dialog, "Next slide").getAttribute("aria-disabled")).toBe(
      "true",
    );

    await click(button(dialog, "Next slide"));
    expect(shownSlide(dialog)?.textContent).toBe("Third");
    await click(button(dialog, "Previous slide"));
    expect(shownSlide(dialog)?.textContent).toBe("Second");
  });

  it("jumps to a slide from its dot", async () => {
    const dialog = await openDialog();

    await click(button(dialog, "Show slide 3"));

    expect(shownSlide(dialog)?.textContent).toBe("Third");
    expect(button(dialog, "Show slide 3").getAttribute("aria-current")).toBe(
      "true",
    );
  });

  it("starts at the first slide each time it opens", async () => {
    const dialog = await openDialog();
    await press(dialog, "ArrowRight");

    open.value = false;
    await flushPromises();
    open.value = true;
    await flushPromises();

    const reopened = document.querySelector<HTMLElement>(
      '[data-testid="seasonal-wrap-dialog"]',
    )!;
    expect(shownSlide(reopened)?.textContent).toBe("First");
  });

  it("holds the global shortcuts while open", async () => {
    await openDialog();
    expect(store.dialogActive).toBe(true);

    open.value = false;
    await flushPromises();

    expect(store.dialogActive).toBe(false);
  });

  it("closes when the page behind it changes", async () => {
    await openDialog();

    await router.push("/discover");
    await flushPromises();

    expect(open.value).toBe(false);
    expect(store.dialogActive).toBe(false);
  });
});
