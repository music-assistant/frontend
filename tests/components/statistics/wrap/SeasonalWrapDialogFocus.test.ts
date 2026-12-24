import SeasonalWrapDialog from "@/components/statistics/wrap/SeasonalWrapDialog.vue";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { seasonalWrap } from "../../../fixtures/seasonalWrap";

const { api } = await vi.hoisted(async () => {
  const { ref } = await import("vue");
  return { api: { state: ref("initialized"), getSeasonalWrap: vi.fn() } };
});

vi.mock("@/plugins/api", () => ({
  default: api,
  ConnectionState: { INITIALIZED: "initialized" },
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => true },
}));

enableAutoUnmount(afterEach);

const { open, load } = useSeasonalWrap();

beforeAll(async () => {
  api.getSeasonalWrap.mockResolvedValue(seasonalWrap());
  await load();
});

afterEach(() => {
  open.value = false;
});

const pressKey = async (element: HTMLElement, key: string) => {
  element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  await flushPromises();
};

const openDialog = async () => {
  mount(SeasonalWrapDialog, {
    attachTo: document.body,
    global: {
      plugins: [
        i18n,
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: "/", component: { template: "<div />" } }],
        }),
      ],
    },
  });
  open.value = true;
  await flushPromises();
  return document.querySelector<HTMLElement>(
    '[data-testid="seasonal-wrap-dialog"]',
  )!;
};

describe("SeasonalWrapDialog focus", () => {
  it("opens with the focus on the slides", async () => {
    const dialog = await openDialog();

    expect(document.activeElement).toBe(
      dialog.querySelector('[role="region"]'),
    );
  });

  it("keeps the focus in the dialog when the slide holding it goes away", async () => {
    const dialog = await openDialog();
    await pressKey(dialog, "ArrowRight");
    await pressKey(dialog, "ArrowRight");
    const play = dialog.querySelector<HTMLElement>(
      'button[aria-label="Play Hello"]',
    )!;
    play.focus();

    await pressKey(play, "ArrowLeft");

    expect(document.activeElement).toBe(
      dialog.querySelector('[role="region"]'),
    );
  });
});
