import PlayerBarMobileVolumeSheet from "@/layouts/default/PlayerOSD/PlayerBarMobileVolumeSheet.vue";
import type { Player } from "@/plugins/api/interfaces";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

vi.mock("@/helpers/players", () => ({
  getPlayerDisplayName: (player: Player) => player.name,
}));

let wrapper: VueWrapper | undefined;

async function mountOpenSheet() {
  wrapper = mount(PlayerBarMobileVolumeSheet, {
    props: { open: true, player: { name: "Player A" } as Player },
    attachTo: document.body,
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { PlayerVolumePanel: true },
    },
  });
  await flushPromises();
  // reka-ui starts listening for outside presses a tick after it opens
  await new Promise((resolve) => setTimeout(resolve, 0));
  return wrapper;
}

function outsideElement(attributes: Record<string, string> = {}) {
  const element = document.createElement("div");
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  document.body.appendChild(element);
  return element;
}

async function pressOn(element: Element) {
  element.dispatchEvent(
    new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" }),
  );
  await flushPromises();
}

describe("PlayerBarMobileVolumeSheet", () => {
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = "";
  });

  // the player bar floats over the sheet; like the other player bar popouts it
  // has to stay usable, and a popout below must still see the press that
  // opened this one
  it("leaves the player bar usable while it is open", async () => {
    await mountOpenSheet();

    expect(document.body.style.pointerEvents).not.toBe("none");
  });

  // closing on the press itself would fade the backdrop out from under a long
  // press, and its release would land on the page below
  it("closes on a click on its backdrop, not on the press before it", async () => {
    const sheet = await mountOpenSheet();

    const backdrop = document.querySelector<HTMLElement>(
      "[data-player-volume-backdrop]",
    );
    expect(backdrop).not.toBeNull();
    await pressOn(backdrop!);
    expect(sheet.emitted("update:open")).toBeUndefined();

    backdrop?.click();
    await flushPromises();
    expect(sheet.emitted("update:open")?.at(-1)).toEqual([false]);
  });

  it("closes on a press elsewhere on the player bar", async () => {
    const sheet = await mountOpenSheet();

    await pressOn(outsideElement());

    expect(sheet.emitted("update:open")?.at(-1)).toEqual([false]);
  });

  // the bar's slider opens and closes this sheet itself, and a drag on it
  // moves the grouped volume the sheet is showing
  it("leaves a press on the bar's volume slider to that slider", async () => {
    const sheet = await mountOpenSheet();

    await pressOn(outsideElement({ "data-player-volume-trigger": "" }));

    expect(sheet.emitted("update:open")).toBeUndefined();
  });
});
