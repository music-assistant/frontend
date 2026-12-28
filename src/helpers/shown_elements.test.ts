import { afterEach, describe, expect, it } from "vitest";
import { isShown } from "./shown_elements";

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
