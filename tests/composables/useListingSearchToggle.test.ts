import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref, type EffectScope } from "vue";
import { useListingSearchToggle } from "@/composables/useListingSearchToggle";

const { storeMock } = vi.hoisted(() => ({
  storeMock: {
    mobileLayout: false,
    dialogActive: false,
    showPlayersMenu: false,
  },
}));

vi.mock("@/plugins/store", () => ({ store: storeMock }));

describe("useListingSearchToggle", () => {
  let scope: EffectScope | undefined;

  beforeEach(() => {
    storeMock.mobileLayout = false;
    storeMock.dialogActive = false;
    storeMock.showPlayersMenu = false;
  });

  afterEach(() => {
    scope?.stop();
    scope = undefined;
  });

  function setup() {
    const text = ref("");
    const shown = ref(true);
    scope = effectScope();
    const search = scope.run(() =>
      useListingSearchToggle(
        text,
        (): boolean => search.open.value && shown.value,
      ),
    )!;
    const field = { focus: vi.fn() };
    const row = { focus: vi.fn() };
    search.field.value = field;
    search.row.value = row;
    return { text, shown, search, field, row };
  }

  function pressEscape() {
    const event = new KeyboardEvent("keydown", {
      key: "Escape",
      cancelable: true,
    });
    document.dispatchEvent(event);
    return event;
  }

  it("opens and focuses the field, then closes and clears the text", async () => {
    const { text, search, field, row } = setup();

    search.toggle();
    await nextTick();
    expect(search.open.value).toBe(true);
    expect(field.focus).toHaveBeenCalledOnce();
    expect(row.focus).not.toHaveBeenCalled();

    text.value = "bach";
    search.toggle();
    expect(search.open.value).toBe(false);
    expect(text.value).toBe("");
  });

  it("focuses the row on a phone", async () => {
    storeMock.mobileLayout = true;
    const { search, field, row } = setup();

    search.toggle();
    await nextTick();
    expect(row.focus).toHaveBeenCalledOnce();
    expect(field.focus).not.toHaveBeenCalled();
  });

  it("opens when text is set", async () => {
    const { text, search } = setup();

    text.value = "bach";
    await nextTick();
    expect(search.open.value).toBe(true);
  });

  it("closes an open search on Escape", () => {
    const { text, search } = setup();
    search.toggle();
    text.value = "bach";

    const event = pressEscape();
    expect(event.defaultPrevented).toBe(true);
    expect(search.open.value).toBe(false);
    expect(text.value).toBe("");
  });

  it("leaves Escape alone while closed, hidden or behind a dialog", () => {
    const { shown, search } = setup();

    expect(pressEscape().defaultPrevented).toBe(false);

    shown.value = false;
    search.toggle();
    expect(pressEscape().defaultPrevented).toBe(false);
    expect(search.open.value).toBe(true);

    shown.value = true;
    storeMock.dialogActive = true;
    expect(pressEscape().defaultPrevented).toBe(false);
    expect(search.open.value).toBe(true);
  });
});
