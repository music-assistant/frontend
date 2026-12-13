import { SHOW_GROUPED_PLAYERS_PREFERENCE } from "@/composables/useOrderedPlayers";
import ItemContextMenu from "@/layouts/default/ItemContextMenu.vue";
import type { Player, User } from "@/plugins/api/interfaces";
import type { ContextMenuDialogEvent } from "@/plugins/eventbus";
import { flushPromises, mount } from "@vue/test-utils";
import { markRaw, nextTick } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { player } from "../fixtures/player";
import { user } from "../fixtures/user";

const { apiMock, eventHandlers, storeMock } = vi.hoisted(() => ({
  apiMock: { players: {} as Record<string, Player> },
  eventHandlers: new Map<string, (event: ContextMenuDialogEvent) => void>(),
  storeMock: {
    activePlayer: undefined,
    activePlayerId: undefined,
    currentUser: undefined as User | undefined,
    dialogActive: false,
    showPlayersMenu: true,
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
  default: apiMock,
}));

vi.mock("@/helpers/icon", () => ({
  getLucideIcon: () => undefined,
  PLAYER_ICON_FALLBACK: "speaker",
}));

// only the rule for grouped players matters to the player submenu here
vi.mock("@/helpers/players", () => ({
  getGroupedWithLabel: (candidate: Player) =>
    candidate.synced_to ? `Grouped with ${candidate.synced_to}` : undefined,
  getPlayerDisplayName: (candidate: Player) => candidate.name,
  getPlayerIcon: () => undefined,
  playerVisible: (candidate: Player, allowGroupChilds = false) =>
    allowGroupChilds || !candidate.synced_to,
}));

const passthroughStub = { template: "<div><slot /></div>" };

function mountContextMenu() {
  return mount(ItemContextMenu, {
    global: {
      mocks: {
        $t: (key: string) => key,
      },
      stubs: {
        DropdownMenu: passthroughStub,
        DropdownMenuContent: passthroughStub,
        DropdownMenuItem: passthroughStub,
        DropdownMenuSeparator: passthroughStub,
        DropdownMenuSub: passthroughStub,
        DropdownMenuSubContent: passthroughStub,
        DropdownMenuSubTrigger: passthroughStub,
        PlayerIcon: passthroughStub,
      },
    },
  });
}

describe("ItemContextMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    eventHandlers.clear();
    storeMock.currentUser = undefined;
    storeMock.dialogActive = false;
    storeMock.showPlayersMenu = true;
    apiMock.players = {};
  });

  it.each([
    [undefined, [["Attic", "Grouped with kitchen"], ["Kitchen"]]],
    [false, [["Kitchen"]]],
  ])(
    "lists grouped players to play on as the user chose (%s)",
    async (showGroupedPlayers, expectedEntries) => {
      apiMock.players = {
        kitchen: player({ player_id: "kitchen", name: "Kitchen" }),
        attic: player({
          player_id: "attic",
          name: "Attic",
          synced_to: "kitchen",
        }),
      };
      storeMock.currentUser = user({
        preferences:
          showGroupedPlayers === undefined
            ? {}
            : { [SHOW_GROUPED_PLAYERS_PREFERENCE]: showGroupedPlayers },
      });
      const wrapper = mountContextMenu();
      eventHandlers.get("contextmenu")?.({
        items: [],
        posX: 10,
        posY: 20,
        showPlayMenuHeader: true,
      });
      await nextTick();

      const playerEntries = wrapper
        .findAll("span.flex-col")
        .map((entry) => entry.findAll("span").map((line) => line.text()));
      expect(playerEntries).toEqual(expectedEntries);
      wrapper.unmount();
    },
  );

  it("closes on an outside pointer without closing PlayerSelect in the same event", async () => {
    const wrapper = mountContextMenu();
    eventHandlers.get("contextmenu")?.({
      items: [{ label: "rename" }],
      posX: 10,
      posY: 20,
    });
    await nextTick();
    await nextTick();
    expect(storeMock.dialogActive).toBe(true);

    wrapper
      .get("[data-item-context-menu]")
      .element.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true }),
      );
    await Promise.resolve();
    expect(storeMock.dialogActive).toBe(true);

    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    expect(storeMock.dialogActive).toBe(true);

    await Promise.resolve();
    expect(storeMock.dialogActive).toBe(false);
    wrapper.unmount();
  });

  it("stays open for pointers inside a select dropdown teleported to body", async () => {
    const wrapper = mountContextMenu();
    eventHandlers.get("contextmenu")?.({
      items: [{ label: "visualizer_options" }],
      posX: 10,
      posY: 20,
    });
    await nextTick();
    await nextTick();
    expect(storeMock.dialogActive).toBe(true);

    // A menu row's Select (e.g. the visualizer preset picker) teleports its
    // list to <body>; touching it to scroll starts with a pointerdown there.
    const selectContent = document.createElement("div");
    selectContent.setAttribute("data-slot", "select-content");
    const selectItem = document.createElement("div");
    selectContent.appendChild(selectItem);
    document.body.appendChild(selectContent);

    selectItem.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true }),
    );
    await Promise.resolve();
    expect(storeMock.dialogActive).toBe(true);

    selectContent.remove();
    wrapper.unmount();
  });

  // the menu can open under a held right button or long-press finger; a menu
  // item selects on a pointerup that is not default-prevented
  it("ignores the release of the press that opened it, not a later one", async () => {
    const wrapper = mountContextMenu();
    eventHandlers.get("contextmenu")?.({
      items: [{ label: "exclude_genre" }],
      posX: 10,
      posY: 20,
    });
    await nextTick();
    await nextTick();
    // the menu is not attached, so the presses go where the document sees them
    const menu = document.body;
    const release = () => {
      const event = new PointerEvent("pointerup", {
        bubbles: true,
        cancelable: true,
      });
      menu.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(release()).toBe(true);
    menu.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect(release()).toBe(false);
    wrapper.unmount();
  });

  // the same, through reka's own menu item: what the stubs above stand in for
  it("does not pick the item under the press that opened the real menu", async () => {
    const action = vi.fn();
    const wrapper = mount(ItemContextMenu, {
      attachTo: document.body,
      global: {
        mocks: { $t: (key: string) => key },
        stubs: { PlayerIcon: passthroughStub },
      },
    });
    eventHandlers.get("contextmenu")?.({
      items: [{ label: "exclude_genre", action }],
      posX: 10,
      posY: 20,
    });
    await flushPromises();
    const item = document.querySelector<HTMLElement>("[role=menuitem]")!;
    // reka reads currentTarget after a tick; a browser runs that tick while
    // the event is still dispatching, jsdom only once it has finished
    const pointer = (type: string) => {
      const event = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerType: "mouse",
      });
      Object.defineProperty(event, "currentTarget", { value: item });
      item.dispatchEvent(event);
    };

    pointer("pointerup");
    await flushPromises();
    expect(action).not.toHaveBeenCalled();

    // a fresh press then picks it, which reka finishes with the click
    pointer("pointerdown");
    pointer("pointerup");
    item.click();
    await flushPromises();
    expect(action).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it("renders a subComponent item as a popout with its props", async () => {
    const popout = markRaw({
      props: ["playerId"],
      template: "<div data-test-popout>{{ playerId }}</div>",
    });
    const wrapper = mountContextMenu();
    eventHandlers.get("contextmenu")?.({
      items: [
        {
          label: "settings.visualizer_enabled.label",
          subComponent: popout,
          componentProps: { playerId: "kitchen" },
        },
      ],
      posX: 10,
      posY: 20,
    });
    await nextTick();
    await nextTick();

    // menuItemLabel resolves the label through the real i18n catalog
    expect(wrapper.text()).toContain("MilkDrop visualizer");
    expect(wrapper.get("[data-test-popout]").text()).toBe("kitchen");
    wrapper.unmount();
  });

  it("shows the text of an item as it is, never as a translation", async () => {
    const wrapper = mountContextMenu();
    eventHandlers.get("contextmenu")?.({
      items: [
        { label: "provider_menu_action/demo/a", text: "show_info" },
        {
          label: "provider_menu_action/demo/b",
          text: "{0} @:show_info <b>bold</b>",
        },
      ],
      posX: 10,
      posY: 20,
    });
    await nextTick();
    await nextTick();

    const rows = wrapper.findAll("span.truncate").map((row) => row.text());
    expect(rows).toEqual(["show_info", "{0} @:show_info <b>bold</b>"]);
    expect(wrapper.find("b").exists()).toBe(false);
    wrapper.unmount();
  });

  it("shows a plugin's entries as they are in a submenu under its name, cut off as the other entries", async () => {
    // a translated label may be 80 characters long
    const long =
      "Ask the demo plugin about this track and all it knows about it, all at once, now";
    expect(long).toHaveLength(80);
    const wrapper = mountContextMenu();
    eventHandlers.get("contextmenu")?.({
      items: [
        {
          label: "provider_menu/demo",
          text: "{0} @:show_info",
          subItems: [
            { label: "provider_menu_action/demo/a", text: long },
            {
              label: "provider_menu_action/demo/b",
              text: "Send to the frame",
              disabled: true,
            },
          ],
        },
      ],
      posX: 10,
      posY: 20,
    });
    await nextTick();
    await nextTick();

    const lines = wrapper.findAll("span.truncate");
    expect(lines.map((line) => line.text())).toEqual([
      "{0} @:show_info",
      long,
      "Send to the frame",
    ]);
    expect(lines.every((line) => line.classes().includes("min-w-0"))).toBe(
      true,
    );
    // the submenu is capped as the menu, so a long entry is cut off on a phone
    expect(lines[1].element.parentElement!.parentElement!.classList).toContain(
      "max-w-[min(92vw,350px)]",
    );
    expect(lines[2].element.parentElement!.getAttribute("disabled")).toBe(
      "true",
    );
    wrapper.unmount();
  });

  it("shows the subtitle of a submenu entry as a smaller line below its label", async () => {
    const wrapper = mountContextMenu();
    eventHandlers.get("contextmenu")?.({
      items: [
        {
          label: "select_source",
          subItems: [
            { label: "den-line-in", text: "Line In", subtitle: "Den" },
            { label: "queue", text: "Queue" },
          ],
        },
      ],
      posX: 10,
      posY: 20,
    });
    await nextTick();
    await nextTick();

    const subtitle = wrapper.get("span.text-muted-foreground");
    expect(subtitle.text()).toBe("Den");
    expect(subtitle.classes()).toEqual(
      expect.arrayContaining(["text-xs", "truncate"]),
    );
    const entry = subtitle.element.parentElement!;
    expect(entry.firstElementChild!.textContent).toBe("Line In");
    expect(entry.classList).toContain("flex-col");
    expect(wrapper.findAll("span.text-muted-foreground")).toHaveLength(1);
    wrapper.unmount();
  });

  it("keeps a long menu within the room the screen leaves, scrolling the rest", async () => {
    const wrapper = mountContextMenu();
    eventHandlers.get("contextmenu")?.({
      items: [{ label: "show_info" }],
      posX: 10,
      posY: 20,
    });
    await nextTick();

    expect(wrapper.get("[data-item-context-menu]").classes()).toEqual(
      expect.arrayContaining([
        "max-h-[min(85vh,var(--reka-dropdown-menu-content-available-height))]",
        "overflow-y-auto",
      ]),
    );
    wrapper.unmount();
  });
});
