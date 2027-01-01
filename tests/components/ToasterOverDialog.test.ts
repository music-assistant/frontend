import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Toaster } from "@/components/ui/sonner";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { toast } from "vue-sonner";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const open = ref(false);

const Host = defineComponent(() => () => [
  h(Toaster, { closeButton: true }),
  h("div", { "data-testid": "outside" }),
  h(
    Dialog,
    {
      open: open.value,
      "onUpdate:open": (value: boolean) => (open.value = value),
    },
    () => h(DialogContent, () => "body"),
  ),
]);

const find = (selector: string): Element => {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`${selector} did not render`);
  return element;
};

const press = async (
  selector: string,
  pointerType = "mouse",
): Promise<void> => {
  find(selector).dispatchEvent(
    new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      pointerType,
    }),
  );
  await flushPromises();
};

beforeEach(async () => {
  open.value = true;
  mount(Host, { attachTo: document.body });
  toast("Saved", { action: { label: "Undo", onClick: () => {} } });
  // reka registers its document listener in a setTimeout(0)
  await new Promise((resolve) => setTimeout(resolve));
  await flushPromises();
});

enableAutoUnmount(afterEach);

// after hooks run in reverse order, so the toaster is still mounted here
afterEach(() => {
  toast.dismiss();
});

describe("a toast over an open dialog", () => {
  it.each(["[data-close-button]", "[data-action]"])(
    "keeps the dialog open when %s is pressed",
    async (button) => {
      await press(button);

      expect(open.value).toBe(true);
    },
  );

  // on touch the dialog closes on the next click, which a drag does not send
  it("keeps the dialog open when a toast is tapped after a drag outside", async () => {
    await press("[data-testid=outside]", "touch");
    find("[data-action]").dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    );
    await flushPromises();

    expect(open.value).toBe(true);
  });

  it("leaves a press elsewhere outside to close the dialog", async () => {
    await press("[data-testid=outside]");

    expect(open.value).toBe(false);
  });

  // no css is computed here, so this pins the class that undoes the body's none
  it("can be hit while the dialog blocks the rest of the page", () => {
    expect(document.body.style.pointerEvents).toBe("none");
    expect(find("[data-sonner-toaster]").classList).toContain(
      "pointer-events-auto",
    );
  });
});
