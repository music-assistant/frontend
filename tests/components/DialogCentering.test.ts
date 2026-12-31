import { AlertDialog, AlertDialogContent } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import css from "@/styles/style.css?inline";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, type Component } from "vue";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

enableAutoUnmount(afterEach);

async function renderOpen(root: Component, content: Component, slot: string) {
  const Host = defineComponent(
    () => () => h(root, { open: true }, () => h(content, () => "body")),
  );
  mount(Host, { attachTo: document.body });
  await flushPromises();
  const element = document.querySelector(`[data-slot="${slot}"]`);
  if (!element) throw new Error(`${slot} did not render`);
  return element;
}

// WebKitGTK, the Linux desktop app's webview, blurs the text of a box whose
// translate lands on a half pixel, which a plain -50% does on every odd size.
// Safari 18 and 26 give a box centred by auto margins the wrong height, so the
// translate stays and is rounded. No layout runs here, so these tests only pin
// the classes and the declarations behind them.
describe.each([
  ["dialog", Dialog, DialogContent, "dialog-content"],
  ["alert dialog", AlertDialog, AlertDialogContent, "alert-dialog-content"],
])("%s content", (_name, root, content, slot) => {
  it("centres with the shared translate and keeps its automatic height", async () => {
    const element = await renderOpen(root, content, slot);

    expect(element.classList).toContain("top-[50%]");
    expect(element.classList).toContain("left-[50%]");
    expect(element.classList).toContain("translate-x-(--dialog-centering)");
    expect(element.classList).toContain("translate-y-(--dialog-centering)");
    expect(element.className).not.toMatch(/\b(m-auto|h-fit|inset-0)\b/);
  });

  it("lets a dialog place itself vertically", async () => {
    const placed = defineComponent(
      (_props, { slots }) =>
        () =>
          h(content, { class: "top-[8%] translate-y-0" }, slots),
    );
    const element = await renderOpen(root, placed, slot);

    expect(element.classList).toContain("translate-y-0");
    expect(element.classList).toContain("translate-x-(--dialog-centering)");
    expect(element.className).not.toContain("translate-y-(--dialog-centering)");
    expect(element.classList).not.toContain("top-[50%]");
  });
});

describe("the dialog centring translate", () => {
  const styles = css.replace(/\s+/g, "");
  const rounded =
    "@supports(translate:round(-50%,1px)){:root{--dialog-centering:round(-50%,1px);}}";

  it("is rounded to whole pixels where the browser can", () => {
    expect(styles).toContain(rounded);
  });

  it("falls back to a plain half for a browser without round()", () => {
    const fallback = styles.indexOf(":root{--dialog-centering:-50%;}");
    expect(fallback).toBeGreaterThan(-1);
    expect(fallback).toBeLessThan(styles.indexOf(rounded));
  });
});
