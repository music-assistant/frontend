import PlayerFullscreenPanel from "@/layouts/default/PlayerOSD/PlayerFullscreenPanel.vue";
import router from "@/plugins/router";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/plugins/router", async () => {
  const { createMemoryHistory, createRouter } = await import("vue-router");
  const page = { template: "<div />" };
  return {
    default: createRouter({
      history: createMemoryHistory(),
      routes: ["/", "/albums", "/tracks"].map((path) => ({
        path,
        component: page,
      })),
    }),
  };
});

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

it("holds back Browser Back but not other navigation while open", async () => {
  await router.push("/albums");
  await wrapper.setProps({ open: true });

  router.back();
  await flushPromises();
  expect(router.currentRoute.value.path).toBe("/albums");

  await router.push("/tracks");
  expect(router.currentRoute.value.path).toBe("/tracks");

  await wrapper.setProps({ open: false });
  router.back();
  await flushPromises();
  expect(router.currentRoute.value.path).toBe("/albums");
});
