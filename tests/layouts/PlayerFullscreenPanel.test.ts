import PlayerFullscreenPanel from "@/layouts/default/PlayerOSD/PlayerFullscreenPanel.vue";
import router from "@/plugins/router";
import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/plugins/router", async () => {
  const { createRouter, createWebHashHistory } = await import("vue-router");
  return {
    default: createRouter({
      history: createWebHashHistory(),
      routes: ["/albums", "/tracks", "/artists"].map((path) => ({
        path,
        component: { template: "<div />" },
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

it("holds back browser Back, but not other navigation, while open", async () => {
  const path = () => router.currentRoute.value.path;
  const back = async () => {
    const settled = new Promise<void>((resolve) => {
      const stop = router.afterEach(() => {
        stop();
        resolve();
      });
    });
    window.history.back();
    await settled;
  };
  await router.push("/albums");
  await router.push("/tracks");

  await wrapper.setProps({ open: true });
  await back();
  expect(path()).toBe("/tracks");
  await vi.waitFor(() => expect(window.location.hash).toBe("#/tracks"));
  // lets the step that undid Back pass
  await new Promise((resolve) => setTimeout(resolve));

  await router.push("/artists");
  expect(path()).toBe("/artists");

  await wrapper.setProps({ open: false });
  await back();
  expect(path()).toBe("/tracks");
});
