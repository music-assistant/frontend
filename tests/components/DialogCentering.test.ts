import { AlertDialog, AlertDialogContent } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent } from "@/components/ui/dialog";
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
// translate lands on a half pixel, which -50% does on every odd size.
describe.each([
  ["dialog", Dialog, DialogContent, "dialog-content"],
  ["alert dialog", AlertDialog, AlertDialogContent, "alert-dialog-content"],
])("%s content", (_name, root, content, slot) => {
  it("centres by layout instead of a half-size translate", async () => {
    const element = await renderOpen(root, content, slot);

    expect(element.className).not.toMatch(/translate-[xy]-\[-50%\]/);
    expect(element.classList).toContain("inset-0");
    expect(element.classList).toContain("m-auto");
    expect(element.classList).toContain("h-fit");
  });
});
