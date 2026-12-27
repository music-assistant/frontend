import ItemContextMenu from "@/layouts/default/ItemContextMenu.vue";
import type { ContextMenuDialogEvent } from "@/plugins/eventbus";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { eventHandlers, storeMock } = vi.hoisted(() => ({
  eventHandlers: new Map<string, (event: ContextMenuDialogEvent) => void>(),
  storeMock: {
    activePlayer: undefined,
    activePlayerId: undefined,
    contextMenuItemUri: undefined as string | undefined,
    dialogActive: false,
    showPlayersMenu: false,
  },
}));

vi.mock("@/plugins/eventbus", () => ({
  eventbus: {
    off: vi.fn((event: string) => eventHandlers.delete(event)),
    on: vi.fn(
      (event: string, handler: (payload: ContextMenuDialogEvent) => void) => {
        eventHandlers.set(event, handler);
      },
    ),
  },
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => false },
}));

vi.mock("@/plugins/api", () => ({
  default: {
    players: {},
  },
}));

vi.mock("@/helpers/icon", () => ({
  getLucideIcon: () => undefined,
  PLAYER_ICON_FALLBACK: "speaker",
}));

vi.mock("@/helpers/players", () => ({
  playerVisible: () => true,
}));

enableAutoUnmount(afterEach);

const TRACK_URI = "library://track/1";

async function settle() {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

function pointerDown(target: Element) {
  target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
}

async function openMenu(itemUri?: string) {
  eventHandlers.get("contextmenu")?.({
    items: [{ label: "add_to_queue", action: vi.fn() }],
    posX: 10,
    posY: 20,
    itemUri,
  });
  await settle();
}

function menuItem(label: string) {
  const item = [
    ...document.querySelectorAll<HTMLElement>("[role=menuitem]"),
  ].find((el) => el.textContent?.includes(label));
  if (!item) throw new Error(`no menu item ${label}`);
  return item;
}

function menuIsOpen() {
  return document.querySelector("[data-item-context-menu]") !== null;
}

describe("ItemContextMenu marks the item it was used for", () => {
  beforeEach(() => {
    eventHandlers.clear();
    storeMock.contextMenuItemUri = undefined;
    storeMock.dialogActive = false;
    mount(ItemContextMenu, {
      attachTo: document.body,
      global: { mocks: { $t: (key: string) => key } },
    });
  });

  it("keeps the item marked after picking an action", async () => {
    await openMenu(TRACK_URI);
    expect(storeMock.contextMenuItemUri).toBe(TRACK_URI);

    const item = menuItem("add_to_queue");
    pointerDown(item);
    item.click();
    await settle();

    expect(menuIsOpen()).toBe(false);
    expect(storeMock.contextMenuItemUri).toBe(TRACK_URI);
  });

  it("releases the item on the next click", async () => {
    await openMenu(TRACK_URI);
    const item = menuItem("add_to_queue");
    pointerDown(item);
    item.click();
    await settle();

    document.body.click();

    expect(storeMock.contextMenuItemUri).toBeUndefined();
  });

  it("releases the item when a click outside closes the menu", async () => {
    await openMenu(TRACK_URI);

    pointerDown(document.body);
    document.body.click();
    await settle();

    expect(menuIsOpen()).toBe(false);
    expect(storeMock.contextMenuItemUri).toBeUndefined();
  });

  it("hands the mark to the item of the next menu", async () => {
    await openMenu(TRACK_URI);
    document.body.click();

    await openMenu("library://track/2");
    expect(storeMock.contextMenuItemUri).toBe("library://track/2");

    await openMenu();
    expect(storeMock.contextMenuItemUri).toBeUndefined();
  });
});
