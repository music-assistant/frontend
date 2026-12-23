import { useResultScreen } from "@/composables/room-correction/useResultScreen";
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import {
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
} from "vue-router";
import { defineComponent, h } from "vue";

async function mountScreen(
  path = "/adjust?session=session-1",
  history = createMemoryHistory(),
) {
  const router = createRouter({
    history,
    routes: [
      { path: "/", component: { render: () => null } },
      { path: "/adjust", name: "adjust", component: { render: () => null } },
    ],
  });
  await router.push("/");
  await router.push(path);
  let screens!: ReturnType<typeof useResultScreen>;
  mount(
    defineComponent({
      setup() {
        screens = useResultScreen();
        return () => h("div");
      },
    }),
    { global: { plugins: [router] } },
  );
  return { router, screens };
}

describe("useResultScreen", () => {
  it("opens Adjust as a history entry that Back leaves again", async () => {
    const { router, screens } = await mountScreen();

    screens.open("adjust");
    await flushPromises();
    expect(screens.screen.value).toBe("adjust");
    expect(router.currentRoute.value.query.session).toBe("session-1");

    screens.back();
    await flushPromises();
    expect(screens.screen.value).toBe("listen");
    expect(router.currentRoute.value.fullPath).toBe(
      "/adjust?session=session-1",
    );
  });

  it("goes back to Listen in place when the page was opened on Adjust", async () => {
    const { router, screens } = await mountScreen("/adjust?screen=adjust");

    screens.back();
    await flushPromises();

    expect(screens.screen.value).toBe("listen");
    // the entry before is another page, which Back must not leave to
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/");
  });

  it("goes back from the name step to the screen it was opened from", async () => {
    // only a browser history knows the entry before
    const { screens } = await mountScreen(
      "/adjust?session=session-1",
      createWebHashHistory(),
    );
    screens.open("adjust");
    await flushPromises();
    screens.open("name");
    await flushPromises();
    expect(screens.screen.value).toBe("name");

    await screens.back();

    expect(screens.screen.value).toBe("adjust");
  });

  it("shows Listen for a screen it does not know", async () => {
    const { screens } = await mountScreen("/adjust?screen=nonsense");

    expect(screens.screen.value).toBe("listen");
  });
});
