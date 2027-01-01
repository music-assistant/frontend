import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "@/plugins/store";
import { canOpenUnaskedDialog, isShown } from "./shown_elements";

vi.mock("@/plugins/store", () => ({ store: {} }));

afterEach(() => document.body.replaceChildren());

describe("isShown", () => {
  it.each([
    ["an open dialog", '<div role="dialog" data-state="open"></div>', true],
    ["no dialog", '<div role="menu"></div>', false],
    ["a closed dialog", '<div role="dialog" data-state="closed"></div>', false],
    ["a hidden dialog", '<div role="dialog" hidden></div>', false],
    [
      "a dialog inside a hidden element",
      '<div style="display: none"><div role="dialog"></div></div>',
      false,
    ],
    [
      "a closed and an open dialog",
      '<div role="dialog" data-state="closed"></div><div role="dialog"></div>',
      true,
    ],
  ])("with %s", (_case, html, shown) => {
    document.body.innerHTML = html;

    expect(isShown('[role="dialog"]')).toBe(shown);
  });
});

describe("whether a dialog the user did not ask for may open", () => {
  it("may while nothing else keeps the screen", () => {
    expect(canOpenUnaskedDialog()).toBe(true);
  });

  it.each(["dialogActive", "showFullscreenPlayer", "frameless"] as const)(
    "may not with %s set",
    (flag) => {
      store[flag] = true;

      expect(canOpenUnaskedDialog()).toBe(false);

      store[flag] = false;
    },
  );

  it.each(["dialog", "alertdialog"])("may not beside an open %s", (role) => {
    document.body.innerHTML = `<div role="${role}"></div>`;

    expect(canOpenUnaskedDialog()).toBe(false);
  });
});
