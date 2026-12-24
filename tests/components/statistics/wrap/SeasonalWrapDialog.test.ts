import SeasonalWrapDialog from "@/components/statistics/wrap/SeasonalWrapDialog.vue";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { i18n } from "@/plugins/i18n";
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
import { createMemoryHistory, createRouter } from "vue-router";
import { seasonalWrap, untimedSummary } from "../../../fixtures/seasonalWrap";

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

const originalLocale = i18n.global.locale.value;
const { open, load } = useSeasonalWrap();

beforeAll(async () => {
  api.getSeasonalWrap.mockResolvedValue(seasonalWrap());
  await load();
});

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
  open.value = false;
});

const mountDialog = () =>
  mount(SeasonalWrapDialog, {
    attachTo: document.body,
    global: {
      plugins: [
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: "/", component: { template: "<div />" } }],
        }),
      ],
    },
  });

async function openDialog() {
  mountDialog();
  open.value = true;
  await flushPromises();
  const dialog = document.querySelector<HTMLElement>(
    '[data-testid="seasonal-wrap-dialog"]',
  );
  return { dialog: dialog! };
}

describe("SeasonalWrapDialog", () => {
  it("stays closed until it is opened", () => {
    mountDialog();

    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("shows the headline of the wrap, named by its months", async () => {
    const { dialog } = await openDialog();

    expect(dialog.getAttribute("role")).toBe("dialog");
    expect(dialog.textContent).toContain("Your Dec to Feb wrap");
    expect(
      dialog.querySelector('[data-testid="seasonal-wrap-hours"]')?.textContent,
    ).toContain("About 94 hours");
    expect(dialog.textContent).toContain(
      "You listened on 79 of these 90 days.",
    );
    const stats = [
      ...dialog.querySelector("section")!.querySelectorAll("dl > div"),
    ].map((stat) => [
      stat.querySelector("dt")?.textContent?.trim(),
      stat.querySelector("dd")?.textContent?.trim(),
    ]);
    expect(stats).toEqual([
      ["Plays", "1,612"],
      ["Tracks", "486"],
      ["Artists", "173"],
    ]);
  });

  it("leads with the plays when no listening time is known", async () => {
    api.getSeasonalWrap.mockResolvedValueOnce(
      seasonalWrap({ summary: untimedSummary() }),
    );
    const { dialog } = await openDialog();

    expect(
      dialog.querySelector('[data-testid="seasonal-wrap-hours"]')?.textContent,
    ).toContain("1,612 plays");
    const labels = dialog.querySelector("dl")!.querySelectorAll("dt");
    expect([...labels].map((label) => label.textContent)).toEqual([
      "Tracks",
      "Artists",
    ]);
  });

  it("puts the artwork of the top tracks in the mosaic and the first behind the slide", async () => {
    const { dialog } = await openDialog();

    const headline = dialog.querySelector("section")!;
    const sources = [...headline.querySelectorAll("img")].map((image) =>
      image.getAttribute("src"),
    );
    expect(sources).toEqual([
      "https://img.example/hello.jpg",
      "https://img.example/hello.jpg",
      "https://img.example/sun.jpg",
      "https://img.example/opal.jpg",
      "https://img.example/bloom.jpg",
    ]);
  });

  it("shows the dots and both arrows for its five slides and labels its close button", async () => {
    const { dialog } = await openDialog();

    expect(dialog.querySelector('[data-slot="slide-dots"]')).not.toBeNull();
    expect(
      dialog.querySelector('[aria-label="Previous slide"]'),
    ).not.toBeNull();
    expect(dialog.querySelector('[aria-label="Next slide"]')).not.toBeNull();
    expect(
      dialog.querySelector('[data-slot="dialog-close"]')?.textContent,
    ).toContain("Close");
    expect(dialog.querySelector('[aria-live="polite"]')?.textContent).toContain(
      "Slide 1 of 5: Your Dec to Feb wrap",
    );
  });

  it("leaves out the top artists slide when the wrap has no top artists", async () => {
    api.getSeasonalWrap.mockResolvedValueOnce(
      seasonalWrap({ top_artists: [] }),
    );
    const { dialog } = await openDialog();

    expect(dialog.querySelector('[aria-live="polite"]')?.textContent).toContain(
      "Slide 1 of 4: Your Dec to Feb wrap",
    );
    expect(dialog.textContent).toContain("Top tracks");
    expect(dialog.textContent).not.toContain("Top artists");
  });

  it("drops the slide transitions for reduced motion", async () => {
    const { dialog } = await openDialog();

    const slide = dialog.querySelector("section")!;
    expect(slide.className).toContain("motion-reduce:transition-none");
    expect(slide.querySelector(".duration-200")?.className).toContain(
      "motion-reduce:transition-none",
    );
  });

  it("closes on Escape", async () => {
    const { dialog } = await openDialog();

    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await flushPromises();

    expect(open.value).toBe(false);
  });

  it("gives the focus back to what had it when the wrap opened", async () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const { dialog } = await openDialog();
    expect(document.activeElement).not.toBe(opener);

    dialog.querySelector<HTMLElement>('[data-slot="dialog-close"]')!.click();
    await flushPromises();

    expect(open.value).toBe(false);
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe("SeasonalWrapDialog loading the wrap", () => {
  afterEach(() => {
    api.state.value = "initialized";
  });

  it("asks once connected and again after a reconnect", async () => {
    api.state.value = "connecting";
    api.getSeasonalWrap.mockClear();

    mountDialog();
    await flushPromises();
    expect(api.getSeasonalWrap).not.toHaveBeenCalled();

    for (const state of ["initialized", "reconnecting", "initialized"]) {
      api.state.value = state;
      await flushPromises();
    }
    expect(api.getSeasonalWrap).toHaveBeenCalledTimes(2);
  });
});
