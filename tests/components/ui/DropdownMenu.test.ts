import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import globalCss from "@/styles/global.css?inline";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { h } from "vue";

// the bars pinned to the bottom of the screen, as the z-index scale in
// src/styles/global.css names them
const BOTTOM_BARS = [
  "desktop player bar",
  "mobile bottom navigation",
  "floating mobile player bar",
];

const documentedBand = (label: string): number =>
  Number(globalCss.match(new RegExp(`^\\s*(\\d+)\\s+${label}`, "m"))?.[1]);

const zIndex = (element: Element | null): number =>
  Number(element?.className.match(/(?<![\w-])z-\[?(\d+)\]?/)?.[1]);

enableAutoUnmount(afterEach);

describe("DropdownMenuContent", () => {
  it.each(BOTTOM_BARS)("opens above the %s", async (bar) => {
    mount(
      () =>
        h(DropdownMenu, { open: true }, () => [
          h(DropdownMenuTrigger, () => "open"),
          h(DropdownMenuContent, () => h(DropdownMenuItem, () => "item")),
        ]),
      { attachTo: document.body },
    );
    await flushPromises();

    const content = document.querySelector("[data-slot=dropdown-menu-content]");
    expect(documentedBand(bar)).toBeGreaterThan(0);
    expect(zIndex(content)).toBeGreaterThan(documentedBand(bar));
  });
});
