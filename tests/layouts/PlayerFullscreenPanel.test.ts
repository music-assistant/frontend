import PlayerFullscreenPanel from "@/layouts/default/PlayerOSD/PlayerFullscreenPanel.vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let wrapper: VueWrapper;
const content = () => document.querySelector("[role='dialog'] button");

beforeEach(() => {
  wrapper = mount(PlayerFullscreenPanel, {
    props: { open: false },
    slots: { default: "<button>Close</button>" },
    global: { stubs: { transition: false } },
    attachTo: document.body,
  });
});

afterEach(() => wrapper.unmount());

it("keeps the content until it has slid away", async () => {
  expect(content()).toBeNull();
  await wrapper.setProps({ open: true });
  const first = content();
  expect(first).not.toBeNull();

  await wrapper.setProps({ open: false });
  await wrapper.setProps({ open: true });
  expect(content()).toBe(first);

  await wrapper.setProps({ open: false });
  await vi.waitFor(() => expect(content()).toBeNull());
});

it("moves the focus inside on the first Tab only", async () => {
  await wrapper.setProps({ open: true });
  const tab = () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true }),
    );
  expect(document.activeElement).toBe(document.body);
  tab();
  expect(document.activeElement).toBe(content());

  (content() as HTMLElement).blur();
  tab();
  expect(document.activeElement).toBe(document.body);
});
